// End-to-end check of ingestion + Keeper on the local Hardhat node.
//
// Prerequisites (see the module README):
//   docker compose up -d migrate redis blockchain
//   cd blockchain && npx hardhat run scripts/deploy.js --network localhost
//   terminal 2: npm run ingestion      terminal 3: npm run keeper
// Then:  npm run e2e
//
// The script plays every role with the public Hardhat test accounts and checks
// that PostgreSQL and Redis follow the chain. It refuses to run on any network
// other than Hardhat (chainId 31337).
import 'dotenv/config';
import { Contract, JsonRpcProvider, NonceManager, parseEther } from 'ethers';
import IORedis from 'ioredis';
import * as repo from '../src/repositories/index.js';
import { CAMPUS_MARKET_ABI, MARKET_FACTORY_ABI } from '../src/ingestion/adapter/abis.js';
import { DEFAULT_REDIS_URL, DEFAULT_RPC_URL } from '../src/config/constants.js';
import { LOCAL_DEPLOYMENT_FILES, findDeployment } from '../src/config/deployment.js';
import { proposalMetadataHash } from '../src/domain/proposal.js';
import { assertHardhat, hardhatAccount } from './lib/hardhat.js';
import { waitFor, waitForChainTime as waitForChainClock } from './lib/helpers.js';

const provider = new JsonRpcProvider(process.env.RPC_URL ?? DEFAULT_RPC_URL);
const account = (i) => new NonceManager(hardhatAccount(i).connect(provider));
const waitForChainTime = (timestamp) => waitForChainClock(provider, timestamp);

const step = (msg) => console.log(`\n▶ ${msg}`);
const ok = (msg) => console.log(`  ✓ ${msg}`);

await assertHardhat(provider);

// DEPLOYMENT_FILE, else the file of `npm run deploy:local`; with docker-compose
// the deployment stays in its volume, and the addresses on a new local chain
// are the ones in shared/
const deployment = findDeployment({ fallbacks: LOCAL_DEPLOYMENT_FILES });
if (!deployment) throw new Error('Deployment not found: set DEPLOYMENT_FILE');
const [admin, representative, alice, bob] = [account(0), account(4), account(5), account(6)];
const oracles = [account(1), account(2), account(3)];
const factory = new Contract(deployment.marketFactory, MARKET_FACTORY_ABI, admin);
const redis = new IORedis(process.env.REDIS_URL ?? DEFAULT_REDIS_URL);

try {
  step('Draft in PostgreSQL');
  await provider.send('evm_mine', []); // fresh block: its timestamp is "now"
  const { timestamp: chainNow } = await provider.getBlock('latest');
  const deadline = chainNow + 90;
  const trialStart = deadline;
  const trialEnd = trialStart + 30;
  const resolutionDeadline = trialEnd + 120;
  const tag = Date.now();
  const proposal = {
    title: `E2E ${tag}: aula studio aperta fino a mezzanotte`,
    description: 'Created by scripts/e2e-local.js',
    targetThreshold: 7000,
  };
  const metadataHash = proposalMetadataHash(proposal);
  const { rows: [user] } = await repo.pool.query(
    `INSERT INTO users (first_name, last_name, student_id, email, password_hash, role)
     VALUES ('E2E', 'Representative', $1, $2, 'not-a-real-hash', 'REPRESENTATIVE') RETURNING id`,
    [`e2e-${tag}`, `e2e-${tag}@poliba.it`],
  );
  await repo.createDraft({
    creatorId: user.id,
    ...proposal,
    metadataHash,
    strategyAddress: deployment.parimutuelStrategy,
    deadline,
    trialStart,
    trialEnd,
    resolutionDeadline,
  });
  ok(`draft with metadata hash ${metadataHash.slice(0, 10)}…`);

  step('Representative whitelisted and market created on-chain');
  const repAddress = await representative.getAddress();
  if (!(await factory.isWhitelistedRepresentative(repAddress))) {
    await (await factory.setRepresentativeStatus(repAddress, true)).wait();
  }
  const receipt = await (
    await factory
      .connect(representative)
      .createMarket(metadataHash, deployment.parimutuelStrategy, deadline, trialStart, trialEnd, resolutionDeadline)
  ).wait();
  const created = receipt.logs.map((l) => factory.interface.parseLog(l)).find((e) => e?.name === 'MarketCreated');
  const marketAddress = created.args.marketAddress;
  ok(`CampusMarket at ${marketAddress}`);
  // let the creation block pass the confirmation depth
  await provider.send('evm_mine', []);
  await provider.send('evm_mine', []);

  const market = await waitFor('MarketCreated ingested', () => repo.findMarketByContractAddress(marketAddress));
  ok(`ingested as market ${market.id}, state ${market.state}, ${market.oracles.length} oracles`);

  step('Stakes: Alice 1 ETH in favor, Bob 0.5 ETH against');
  const campus = (signer) => new Contract(marketAddress, CAMPUS_MARKET_ABI, signer);
  await (await campus(alice).stakeInFavor({ value: parseEther('1') })).wait();
  await (await campus(bob).stakeAgainst({ value: parseEther('0.5') })).wait();
  await provider.send('evm_mine', []); // let the last block pass the confirmation depth
  const odds = await waitFor('odds in Redis', async () => {
    const h = await redis.hgetall(`market:${market.id}:odds`);
    return h.totalPool === parseEther('1.5').toString() ? h : null;
  });
  ok(`Redis odds: pool ${odds.totalPool}, multiplierInFavor ${odds.multiplierInFavor}`);

  step('Keeper closes the market after the deadline (about 1 minute)');
  await waitForChainTime(deadline);
  const closed = await waitFor('market PENDING', async () => {
    await provider.send('evm_mine', []);
    const m = await repo.findMarketById(market.id);
    return m.state === 'PENDING' ? m : null;
  });
  ok(`state ${closed.state}: closed by the Keeper, no manual transaction`);

  step('Oracles attest after the trial: 2 of 3 say the target was reached');
  await waitForChainTime(trialEnd);
  await (await campus(oracles[0]).attest(true)).wait();
  await (await campus(oracles[1]).attest(true)).wait();
  await provider.send('evm_mine', []);
  const resolved = await waitFor('market RESOLVED', async () => {
    const m = await repo.findMarketById(market.id);
    return m.state === 'RESOLVED' ? m : null;
  });
  ok(`state ${resolved.state}, winning outcome ${resolved.winningOutcome}, ${resolved.attestationCount} attestations`);

  step('Alice claims her payout');
  await (await campus(alice).claim()).wait();
  await provider.send('evm_mine', []);
  const portfolio = await waitFor('claim ingested', async () => {
    const rows = await repo.getPortfolio(await alice.getAddress());
    const row = rows.find((r) => r.marketId === market.id);
    return row?.claim ? row : null;
  });
  ok(`claim of ${portfolio.claim.amount} Wei stored`);

  console.log('\n✅ End-to-end OK: chain → PostgreSQL → Redis → Keeper all aligned');
} finally {
  redis.disconnect();
  await repo.closePool();
}
