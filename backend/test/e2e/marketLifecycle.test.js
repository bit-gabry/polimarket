// End-to-end tests of the whole off-chain stack on the local Hardhat node:
// contracts -> ingestion -> PostgreSQL -> Redis (odds, market-events) -> Keeper.
//
//   docker compose up -d --build        (blockchain, contracts, migrate, ingestion, keeper, ...)
//   cd backend && npm run test:e2e      (about 2 minutes)
//
// The tests play every human role with the public Hardhat accounts and never
// call closeMarket() or cancelMarketDueToTimeout(): those must come from the
// Keeper. They write to the development database and refuse to run on any
// chain other than Hardhat (31337). Skipped unless E2E=1.
//
// Environment (defaults: the ports published by docker-compose):
//   E2E_RPC_URL, E2E_DATABASE_URL, E2E_REDIS_URL
//   E2E_DEPLOYMENT_FILE   default ../shared/deployments/localhost.json
//   E2E_KEEPER_ADDRESS    default Hardhat account #19 (KEEPER_PRIVATE_KEY in docker-compose)
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const RUN = process.env.E2E === '1';

describe('market lifecycle on the local stack', { skip: !RUN && 'set E2E=1 (npm run test:e2e)', concurrency: true }, () => {
  // Market windows, in chain seconds. The Keeper acts 15 s after each deadline.
  const STAKING = 25; // createMarket -> deadline (= trialStart)
  const TRIAL = 5; // trialStart -> trialEnd
  const RESOLUTION = 35; // trialEnd -> resolutionDeadline
  const TIMEOUT_MS = 150_000;

  const HARDHAT_MNEMONIC = 'test test test test test test test test test test test junk';
  const ETH = 10n ** 18n;

  let ethers;
  let repo;
  let cache;
  let payout;
  let vectors;
  let provider;
  let deployment;
  let factory;
  let CAMPUS_MARKET_ABI;
  let keeperAddress;
  let creatorId;
  let unsubscribe;
  const signers = new Map();
  const queues = new Map();
  const events = [];
  const oracles = [];
  const runTag = Date.now();

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /** Hardhat test account #index. */
  function account(index) {
    if (!signers.has(index)) {
      const wallet = ethers.HDNodeWallet.fromPhrase(HARDHAT_MNEMONIC, undefined, `m/44'/60'/0'/0/${index}`);
      signers.set(index, wallet.connect(provider));
    }
    return signers.get(index);
  }

  /**
   * Sends a transaction from account #index and waits for its receipt. The
   * tests run concurrently, but each account sends one transaction at a time:
   * with automining, Hardhat rejects a nonce that arrives out of order.
   * @param {(signer) => Promise<import('ethers').TransactionResponse>} sendTx
   */
  async function sendAs(index, sendTx) {
    const previous = queues.get(index) ?? Promise.resolve();
    const sent = previous.then(() => sendTx(account(index)));
    queues.set(index, sent.catch(() => {}));
    return (await sent).wait();
  }

  /** Polls fn() until it returns a truthy value. */
  async function waitFor(label, fn, timeoutMs = TIMEOUT_MS) {
    const start = Date.now();
    for (;;) {
      const value = await fn();
      if (value) return value;
      if (Date.now() - start > timeoutMs) {
        throw new Error(`Timed out waiting for: ${label} (check: docker compose logs ingestion keeper)`);
      }
      await sleep(500);
    }
  }

  const chainTime = async () => (await provider.getBlock('latest')).timestamp;
  const waitForChainTime = (t, label) => waitFor(label, async () => (await chainTime()) >= t);

  /** Simulates the call and checks the revert reason, without sending a transaction. */
  async function expectRevert(call, reason) {
    await assert.rejects(call, (err) => {
      assert.equal(err.reason ?? err.shortMessage, reason);
      return true;
    });
  }

  const market = (address, signer) => new ethers.Contract(address, CAMPUS_MARKET_ABI, signer);
  const dbMarket = (id) => repo.findMarketById(id);
  const eventsOf = (marketId) => events.filter((e) => e.marketId === String(marketId));

  /** Draft in PostgreSQL, then createMarket on-chain; resolves when ingested. */
  async function createMarket(label) {
    const now = await chainTime();
    const timeline = {
      deadline: now + STAKING,
      trialStart: now + STAKING,
      trialEnd: now + STAKING + TRIAL,
      resolutionDeadline: now + STAKING + TRIAL + RESOLUTION,
    };
    const metadataHash = ethers.keccak256(ethers.toUtf8Bytes(`e2e-${runTag}-${label}`));
    const draft = await repo.createDraft({
      creatorId,
      title: `E2E ${label}`,
      description: 'Created by backend/test/e2e',
      targetThreshold: 7000,
      metadataHash,
      strategyAddress: deployment.parimutuelStrategy,
      ...timeline,
    });

    const receipt = await sendAs(4, (signer) =>
      factory
        .connect(signer)
        .createMarket(
          metadataHash,
          deployment.parimutuelStrategy,
          timeline.deadline,
          timeline.trialStart,
          timeline.trialEnd,
          timeline.resolutionDeadline,
        ),
    );
    const created = receipt.logs
      .map((log) => factory.interface.parseLog(log))
      .find((e) => e?.name === 'MarketCreated');
    const address = created.args.marketAddress;

    const indexed = await waitFor(`MarketCreated of ${label} ingested`, () =>
      repo.findMarketByContractAddress(address),
    );
    assert.equal(indexed.draftId, draft.id, 'the market is linked to its draft by metadata hash');
    assert.equal(indexed.state, 'OPEN');
    assert.deepEqual(indexed.oracles, oracles.map((o) => o.address));
    return { id: indexed.id, address, ...timeline };
  }

  /** Places the stakes in order. */
  async function stake(address, stakes) {
    for (const s of stakes) {
      await sendAs(s.account, (signer) => {
        const contract = market(address, signer);
        const fn = s.outcome === 'IN_FAVOR' ? contract.stakeInFavor : contract.stakeAgainst;
        return fn({ value: BigInt(s.amount) });
      });
    }
  }

  /** attest(vote) by the oracle at committee position i. */
  const attest = (address, i, vote) => sendAs(oracles[i].index, (signer) => market(address, signer).attest(vote));

  async function waitForState(id, state) {
    return waitFor(`market ${id} ${state}`, async () => {
      const m = await dbMarket(id);
      return m.state === state ? m : null;
    });
  }

  /** The transaction that emitted `eventName` was sent by the Keeper wallet. */
  async function assertSentByKeeper(address, eventName) {
    const contract = market(address, provider);
    const [log] = await contract.queryFilter(contract.filters[eventName]());
    assert.ok(log, `${eventName} emitted`);
    const tx = await provider.getTransaction(log.transactionHash);
    assert.equal(tx.from, keeperAddress, `${eventName} sent by the Keeper`);
  }

  /** claim() and the amount of its PayoutClaimed event. */
  async function claim(address, accountIndex) {
    const contract = market(address, provider);
    const receipt = await sendAs(accountIndex, (signer) => market(address, signer).claim());
    const claimed = receipt.logs
      .map((log) => contract.interface.parseLog(log))
      .find((e) => e?.name === 'PayoutClaimed');
    return claimed.args.amount;
  }

  async function waitForStoredClaim(id, accountIndex, amount) {
    const address = await account(accountIndex).getAddress();
    const row = await waitFor(`claim of account #${accountIndex} ingested`, async () => {
      const r = (await repo.getPortfolio(address)).find((p) => p.marketId === id);
      return r?.claim ? r : null;
    });
    assert.equal(row.claim.amount, amount.toString());
  }

  before(async () => {
    ethers = await import('ethers');
    // no 250 ms cache: each transaction must read the current pending nonce
    provider = new ethers.JsonRpcProvider(process.env.E2E_RPC_URL ?? 'http://localhost:8545', undefined, {
      cacheTimeout: -1,
    });
    const { chainId } = await provider.getNetwork();
    if (chainId !== 31337n) throw new Error(`Refusing to run on chainId ${chainId}: Hardhat only`);

    process.env.DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgres://user:password@localhost:5432/polimarket';
    process.env.REDIS_URL = process.env.E2E_REDIS_URL ?? 'redis://localhost:6379';
    repo = await import('../../src/repositories/index.js');
    cache = await import('../../src/redis/index.js');
    ({ CAMPUS_MARKET_ABI } = await import('../../src/ingestion/adapter/abis.js'));
    const { MARKET_FACTORY_ABI } = await import('../../src/ingestion/adapter/abis.js');

    const shared = new URL('../../../shared/', import.meta.url);
    payout = await import(new URL('payout.js', shared));
    vectors = JSON.parse(readFileSync(new URL('test-vectors/payouts.json', shared), 'utf8'));
    deployment = JSON.parse(
      readFileSync(process.env.E2E_DEPLOYMENT_FILE ?? new URL('deployments/localhost.json', shared), 'utf8'),
    );
    if ((await provider.getCode(deployment.marketFactory)) === '0x') {
      throw new Error(`No MarketFactory at ${deployment.marketFactory}: is the "contracts" service done?`);
    }

    factory = new ethers.Contract(deployment.marketFactory, MARKET_FACTORY_ABI, account(0));
    keeperAddress = process.env.E2E_KEEPER_ADDRESS ?? (await account(19).getAddress());

    // the committee must be made of Hardhat accounts, to sign the attestations
    const registry = (await factory.getOracleRegistry()).map((a) => a.toLowerCase());
    for (const address of registry) {
      const index = [...Array(20).keys()].find(
        (i) => ethers.HDNodeWallet.fromPhrase(HARDHAT_MNEMONIC, undefined, `m/44'/60'/0'/0/${i}`).address.toLowerCase() === address,
      );
      if (index === undefined) throw new Error(`Oracle ${address} is not a Hardhat test account`);
      oracles.push({ address, index });
    }

    const representative = await account(4).getAddress();
    if (!(await factory.isWhitelistedRepresentative(representative))) {
      await sendAs(0, (signer) => factory.connect(signer).setRepresentativeStatus(representative, true));
    }
    const user = await repo.createUser({
      firstName: 'E2E',
      lastName: 'Representative',
      studentId: `e2e-${runTag}`,
      email: `e2e-${runTag}@poliba.it`,
      passwordHash: 'not-a-real-hash',
      role: 'REPRESENTATIVE',
    });
    creatorId = user.id;

    unsubscribe = await cache.subscribeMarketEvents((event) => events.push(event));
  });

  after(async () => {
    await unsubscribe?.();
    await cache?.closeRedis();
    await repo?.closePool();
    provider?.destroy();
  });

  // Each scenario of shared/test-vectors/payouts.json becomes a real market:
  // stakes -> Keeper close -> 3 attestations -> RESOLVED -> claims.
  const resolutionScenarios = [
    { index: 0, accounts: { A: 5, B: 6, C: 7, D: 8 }, guards: true },
    { index: 1, accounts: { A: 9, B: 10, C: 11 } },
  ];

  for (const { index, accounts, guards } of resolutionScenarios) {
    test(`resolution and payouts: test-vector scenario ${index}`, async () => {
      const scenario = vectors.scenarios[index];
      const winning = scenario.winningOutcome;
      const m = await createMarket(`scenario-${index}`);
      const stakes = scenario.stakes.map((s) => ({ ...s, account: accounts[s.user] }));

      if (guards) {
        const creatorCall = market(m.address, account(4)).stakeInFavor.staticCall({ value: ETH });
        await expectRevert(creatorCall, 'Creator/Oracles cannot stake');
        const oracle = account(oracles[0].index);
        const oracleCall = market(m.address, oracle).stakeAgainst.staticCall({ value: ETH });
        await expectRevert(oracleCall, 'Creator/Oracles cannot stake');
        await expectRevert(market(m.address, oracle).attest.staticCall(true), 'Invalid state transition');
      }

      await stake(m.address, stakes);

      // Redis odds follow the chain and match the Strategy mirror
      const odds = await waitFor('odds in Redis', async () => {
        const o = await cache.readOdds(m.id);
        return o?.totalPool === scenario.totalPool ? o : null;
      });
      assert.equal(odds.totalInFavor, scenario.totalInFavor);
      assert.equal(odds.totalAgainst, scenario.totalAgainst);
      assert.equal(odds.participants, new Set(scenario.stakes.map((s) => s.user)).size);
      assert.equal(odds.multiplierInFavor, payout.payoutMultiplier(scenario.totalInFavor, scenario.totalPool).toString());
      assert.equal(odds.multiplierAgainst, payout.payoutMultiplier(scenario.totalAgainst, scenario.totalPool).toString());

      // the Keeper closes the market after the deadline
      await waitForState(m.id, 'PENDING');
      await assertSentByKeeper(m.address, 'MarketClosed');
      if (guards) {
        const lateStake = market(m.address, account(5)).stakeInFavor.staticCall({ value: ETH });
        await expectRevert(lateStake, 'Market closed');
      }

      // 2-of-3 quorum reached on the third attestation
      await waitForChainTime(m.trialEnd, 'end of the trial');
      const votes = winning === 'IN_FAVOR' ? [true, false, true] : [false, true, false];
      for (const [i, vote] of votes.entries()) await attest(m.address, i, vote);
      const resolved = await waitForState(m.id, 'RESOLVED');
      assert.equal(resolved.winningOutcome, winning);
      assert.equal(resolved.attestationCount, 3);

      // every winner gets the test-vector payout, losers get nothing
      for (const p of scenario.payouts) {
        const amount = await claim(m.address, accounts[p.user]);
        assert.equal(amount.toString(), p.payout, `payout of ${p.user}`);
        await expectRevert(market(m.address, account(accounts[p.user])).claim.staticCall(), 'Already claimed');
        await waitForStoredClaim(m.id, accounts[p.user], amount);
      }
      const winners = new Set(scenario.payouts.map((p) => p.user));
      for (const user of Object.keys(accounts).filter((u) => !winners.has(u))) {
        await expectRevert(market(m.address, account(accounts[user])).claim.staticCall(), 'No entitlement');
      }
      assert.equal((await provider.getBalance(m.address)).toString(), scenario.dust, 'only the rounding dust is left');

      // market-events: what the API gateways forward to Socket.io
      const received = await waitFor('market-events messages', () => {
        const list = eventsOf(m.id);
        return list.some((e) => e.data.state === 'RESOLVED') ? list : null;
      });
      const ofType = (type) => received.filter((e) => e.type === type);
      assert.equal(ofType('stake:confirmed').length, stakes.length);
      assert.deepEqual(ofType('market:stateChanged').map((e) => e.data.state), ['OPEN', 'PENDING', 'RESOLVED']);
      assert.deepEqual(ofType('oracle:attested').map((e) => e.data.attestationCount), [1, 2, 3]);
      assert.equal(ofType('odds:updated').at(-1).data.totalPool, scenario.totalPool);
    });
  }

  test('no quorum: the Keeper cancels after the resolution deadline and stakes are refunded', async () => {
    const m = await createMarket('timeout');
    await stake(m.address, [
      { account: 12, outcome: 'IN_FAVOR', amount: ETH },
      { account: 13, outcome: 'AGAINST', amount: ETH / 2n },
      { account: 13, outcome: 'IN_FAVOR', amount: ETH / 4n },
    ]);

    await waitForState(m.id, 'PENDING');
    await waitForChainTime(m.trialEnd, 'end of the trial');
    await attest(m.address, 0, true);
    await attest(m.address, 1, false);

    const cancelled = await waitForState(m.id, 'CANCELLED');
    assert.equal(cancelled.cancelReason, 'Resolution timeout expired');
    assert.equal(cancelled.attestationCount, 2);
    await assertSentByKeeper(m.address, 'MarketCancelled');

    // refunds include the stakes on both sides
    assert.equal(await claim(m.address, 12), ETH);
    assert.equal(await claim(m.address, 13), (ETH * 3n) / 4n);
    await waitForStoredClaim(m.id, 13, (ETH * 3n) / 4n);
    assert.equal(await provider.getBalance(m.address), 0n);

    const changes = await waitFor('CANCELLED message', () => {
      const list = eventsOf(m.id).filter((e) => e.type === 'market:stateChanged');
      return list.at(-1)?.data.state === 'CANCELLED' ? list : null;
    });
    assert.equal(changes.at(-1).data.cancelReason, 'Resolution timeout expired');
  });

  test('empty winning pool: the quorum cancels the market and stakes are refunded', async () => {
    const m = await createMarket('empty-pool');
    await stake(m.address, [{ account: 14, outcome: 'AGAINST', amount: ETH }]);

    await waitForState(m.id, 'PENDING');
    await waitForChainTime(m.trialEnd, 'end of the trial');
    await attest(m.address, 0, true);
    await attest(m.address, 1, true);

    const cancelled = await waitForState(m.id, 'CANCELLED');
    assert.equal(cancelled.cancelReason, 'Empty winning pool');
    assert.equal(await claim(m.address, 14), ETH);
    await waitForStoredClaim(m.id, 14, ETH);
  });
});
