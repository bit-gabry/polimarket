// Integration tests of the Data Access layer against a real PostgreSQL.
// They TRUNCATE every table: run them on a dedicated test database.
//   TEST_DATABASE_URL=postgres://user:password@localhost:5432/polimarket_test npm test
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';

const url = process.env.TEST_DATABASE_URL;

if (!url) {
  test('repository integration tests', { skip: 'set TEST_DATABASE_URL to run them' }, () => {});
} else {
  process.env.DATABASE_URL = url;
  const { runner } = await import('node-pg-migrate');
  const repo = await import('../src/repositories/index.js');

  // deterministic lowercase test values
  const addr = (n) => `0x${n.toString(16).padStart(40, '0')}`;
  const hash = (n) => `0x${n.toString(16).padStart(64, '0')}`;
  const ETH = 10n ** 18n;
  const STREAM = 'campus-markets';
  const FACTORY = addr(0xf0);
  const MARKET = addr(0x4444);
  const ORACLES = [addr(0xa1), addr(0xa2), addr(0xa3)];
  const ALICE = addr(0x5551);
  const BOB = addr(0x5552);
  const REP_WALLET = addr(0x1111);

  const timeline = {
    deadline: new Date('2026-12-01T00:00:00Z'),
    trialStart: new Date('2026-12-02T00:00:00Z'),
    trialEnd: new Date('2026-12-16T00:00:00Z'),
    resolutionDeadline: new Date('2026-12-23T00:00:00Z'),
  };
  const secs = (d) => BigInt(d.getTime() / 1000);

  let studentSeq = 0;
  const createUser = (fields) =>
    repo.createUser({
      firstName: 'Mario',
      lastName: 'Rossi',
      studentId: `S${++studentSeq}`,
      passwordHash: 'h',
      ...fields,
    });

  async function createRepAndDraft(metadataHash = hash(0xab)) {
    const rep = await createUser({ email: 'rep@poliba.it', role: 'REPRESENTATIVE' });
    await repo.pairWallet(rep.id, REP_WALLET);
    const draft = await repo.createDraft({
      creatorId: rep.id,
      title: 'Study room open until midnight',
      description: 'Success if average occupancy >= 70% during the trial',
      targetThreshold: 7000,
      metadataHash,
      strategyAddress: addr(0x33),
      ...timeline,
    });
    return { rep, draft };
  }

  let logIndex = 0;
  const ev = (name, blockNumber, args, contractAddress = MARKET) => ({
    name,
    contractAddress,
    txHash: hash(0x1000 + blockNumber * 100 + logIndex),
    logIndex: logIndex++,
    blockNumber,
    blockTime: BigInt(1_790_000_000 + blockNumber * 12),
    args,
  });
  const marketCreated = (blockNumber, metadataHash = hash(0xab), marketAddress = MARKET) =>
    ev(
      'MarketCreated',
      blockNumber,
      {
        marketAddress,
        creator: REP_WALLET,
        metadataHash,
        strategy: addr(0x33),
        deadline: secs(timeline.deadline),
        trialStart: secs(timeline.trialStart),
        trialEnd: secs(timeline.trialEnd),
        resolutionDeadline: secs(timeline.resolutionDeadline),
        oracles: ORACLES,
      },
      FACTORY,
    );

  before(async () => {
    await runner({
      databaseUrl: url,
      dir: 'db/migrations',
      direction: 'up',
      migrationsTable: 'pgmigrations',
      log: () => {},
    });
  });

  beforeEach(async () => {
    logIndex = 0;
    await repo.pool.query(
      `TRUNCATE users, drafts, markets, market_oracles, stakes, claims, oracle_logs, cancel_votes, sync_state
       RESTART IDENTITY CASCADE`,
    );
  });

  after(async () => {
    await repo.closePool();
  });

  describe('users', () => {
    test('create, find case-insensitively, reject duplicate e-mail', async () => {
      const user = await repo.createUser({
        firstName: 'Davide',
        lastName: 'Scarabaggio',
        studentId: '123456',
        email: 'Davide@Poliba.it',
        passwordHash: 'hash',
      });
      assert.equal(user.role, 'STUDENT');
      assert.equal(user.firstName, 'Davide');
      assert.equal(user.lastName, 'Scarabaggio');
      assert.equal((await repo.findUserByEmail('davide@poliba.it')).id, user.id);
      await assert.rejects(createUser({ email: 'DAVIDE@poliba.it' }), repo.isUniqueViolation);
      assert.equal(repo.toPublicUser(user).passwordHash, undefined);
    });

    test('find by student ID, reject duplicate student ID', async () => {
      const user = await createUser({ email: 's@poliba.it', studentId: '654321' });
      assert.equal((await repo.findUserByStudentId('654321')).id, user.id);
      assert.equal(await repo.findUserByStudentId('000000'), null);
      await assert.rejects(createUser({ email: 'other@poliba.it', studentId: '654321' }), repo.isUniqueViolation);
    });

    test('pair a checksummed wallet, stored lowercase and unique', async () => {
      const a = await createUser({ email: 'a@poliba.it' });
      const b = await createUser({ email: 'b@poliba.it' });
      const checksummed = '0xAbCdEf0000000000000000000000000000000001';
      const paired = await repo.pairWallet(a.id, checksummed);
      assert.equal(paired.walletAddress, checksummed.toLowerCase());
      assert.ok(paired.walletPairedAt instanceof Date);
      assert.equal((await repo.findUserByWallet(checksummed)).id, a.id);
      await assert.rejects(repo.pairWallet(b.id, checksummed), repo.isUniqueViolation);
    });
  });

  describe('drafts', () => {
    test('create, update and delete only before deployment', async () => {
      const { rep, draft } = await createRepAndDraft();
      assert.equal(draft.marketId, null);
      const updated = await repo.updateDraft(draft.id, { title: 'New title' });
      assert.equal(updated.title, 'New title');
      assert.equal((await repo.listDraftsByCreator(rep.id)).length, 1);

      await repo.ingestBlockRange({ stream: STREAM, toBlock: 10, events: [marketCreated(10)] });
      assert.equal(await repo.updateDraft(draft.id, { title: 'Too late' }), null);
      assert.equal(await repo.deleteDraft(draft.id), false);
      assert.ok((await repo.findDraftById(draft.id)).marketId);
    });

    test('category: default, update, reject unknown values', async () => {
      const { draft } = await createRepAndDraft();
      assert.equal(draft.category, 'studio');
      assert.equal((await repo.updateDraft(draft.id, { category: 'mensa' })).category, 'mensa');
      await assert.rejects(repo.updateDraft(draft.id, { category: 'cucina' }), repo.isCheckViolation);
    });

    test('reject an invalid timeline', async () => {
      const rep = await createUser({ email: 'r@poliba.it' });
      await assert.rejects(
        repo.createDraft({
          creatorId: rep.id,
          title: 'x',
          description: 'y',
          targetThreshold: 1,
          metadataHash: hash(1),
          strategyAddress: addr(1),
          ...timeline,
          deadline: new Date('2026-12-05T00:00:00Z'),
        }),
        repo.isCheckViolation,
      );
    });
  });

  describe('ingestion', () => {
    test('full market lifecycle, idempotent on replay', async () => {
      await createRepAndDraft();
      const created = marketCreated(10);
      const stakes = [
        ev('StakePlaced', 11, { user: ALICE, position: 0n, amount: 3n * ETH }),
        ev('StakePlaced', 11, { user: BOB, position: 1n, amount: 1n * ETH }),
      ];
      const first = await repo.ingestBlockRange({ stream: STREAM, toBlock: 11, events: [created, ...stakes] });
      assert.deepEqual(first.map((a) => a.applied), [true, true, true]);

      // replaying the same range (e.g. after a crash) changes nothing
      const replay = await repo.ingestBlockRange({ stream: STREAM, toBlock: 11, events: [created, ...stakes] });
      assert.deepEqual(replay.map((a) => a.applied), [false, false, false]);

      await repo.ingestBlockRange({
        stream: STREAM,
        toBlock: 20,
        events: [
          ev('MarketClosed', 12, {}),
          ev('AttestSubmitted', 13, { oracle: ORACLES[0], isAboveThreshold: true }),
          ev('MarketResolved', 14, { winningOutcome: 0n }),
          ev('AttestSubmitted', 14, { oracle: ORACLES[1], isAboveThreshold: true }),
          ev('PayoutClaimed', 15, { user: ALICE, amount: 4n * ETH }),
        ],
      });

      const market = await repo.findMarketByContractAddress(MARKET);
      assert.equal(market.state, 'RESOLVED');
      assert.equal(market.winningOutcome, 'IN_FAVOR');
      assert.deepEqual(market.oracles, ORACLES);
      assert.equal(market.attestationCount, 2);
      assert.equal(market.totalInFavor, (3n * ETH).toString());
      assert.equal(market.totalPool, (4n * ETH).toString());
      assert.equal(market.participants, 2);
      assert.equal(market.deadline.getTime(), timeline.deadline.getTime());
      assert.equal(await repo.getCheckpoint(STREAM), 20);

      const [position] = await repo.getPortfolio(ALICE);
      assert.equal(position.stakedInFavor, (3n * ETH).toString());
      assert.equal(position.stakedAgainst, '0');
      assert.equal(position.claim.amount, (4n * ETH).toString());
      assert.equal((await repo.getPortfolio(BOB))[0].claim, null);

      const movements = await repo.listMovements(ALICE);
      assert.deepEqual(
        movements.map((m) => [m.type, m.outcome, m.amount, m.marketState]),
        [
          ['CLAIM', null, (4n * ETH).toString(), 'RESOLVED'],
          ['STAKE', 'IN_FAVOR', (3n * ETH).toString(), 'RESOLVED'],
        ],
      );
      assert.ok(movements.every((m) => /^0x[0-9a-f]{64}$/.test(m.txHash) && m.blockTime instanceof Date && m.marketTitle));
      assert.deepEqual((await repo.listMovements(BOB)).map((m) => m.type), ['STAKE']);

      const forOracle = await repo.listMarketsForOracle(ORACLES[2]);
      assert.equal(forOracle.length, 1);
      assert.equal(forOracle[0].hasAttested, false);
      assert.equal((await repo.listMarketsForOracle(ORACLES[0]))[0].hasAttested, true);

      // an old MarketClosed replayed later must not move the market back
      assert.equal(await repo.closeMarket(MARKET), null);
      assert.equal((await repo.findMarketById(market.id)).state, 'RESOLVED');
    });

    test('cancel votes are projected once per oracle and exposed to the oracle portal', async function () {
      await createRepAndDraft();
      await repo.ingestBlockRange({ stream: STREAM, toBlock: 10, events: [marketCreated(10)] });
      await repo.ingestBlockRange({
        stream: STREAM,
        toBlock: 14,
        events: [
          ev('MarketClosed', 11, {}),
          ev('CancelVoteSubmitted', 12, { oracle: ORACLES[0], voteCount: 1n }),
          ev('CancelVoteSubmitted', 13, { oracle: ORACLES[1], voteCount: 2n }),
          ev('MarketCancelled', 14, { reason: 'Oracle quorum' }),
        ],
      });

      const market = await repo.findMarketByContractAddress(MARKET);
      assert.equal(market.state, 'CANCELLED');
      assert.equal(market.cancelReason, 'Oracle quorum');
      assert.equal(market.cancelVoteCount, 2);

      // replaying a cancel vote is ignored (one row per oracle and market)
      const [replay] = await repo.ingestBlockRange({
        stream: STREAM,
        toBlock: 14,
        events: [ev('CancelVoteSubmitted', 12, { oracle: ORACLES[0], voteCount: 1n })],
      });
      assert.equal(replay.applied, false);
      assert.equal((await repo.findMarketByContractAddress(MARKET)).cancelVoteCount, 2);

      assert.equal((await repo.listMarketsForOracle(ORACLES[0]))[0].hasVotedCancel, true);
      assert.equal((await repo.listMarketsForOracle(ORACLES[2]))[0].hasVotedCancel, false);
    });

    test('markets created without a draft are ignored, not failed', async () => {
      const [applied] = await repo.ingestBlockRange({
        stream: STREAM,
        toBlock: 10,
        events: [marketCreated(10, hash(0xdead), addr(0x9999))],
      });
      assert.equal(applied.applied, false);
      const [stake] = await repo.ingestBlockRange({
        stream: STREAM,
        toBlock: 11,
        events: [ev('StakePlaced', 11, { user: ALICE, position: 0n, amount: ETH }, addr(0x9999))],
      });
      assert.equal(stake.applied, false);
      assert.equal(await repo.getCheckpoint(STREAM), 11);
    });

    test('a failing event rolls back the whole range and the checkpoint', async () => {
      await createRepAndDraft();
      await repo.ingestBlockRange({ stream: STREAM, toBlock: 10, events: [marketCreated(10)] });
      await assert.rejects(
        repo.ingestBlockRange({
          stream: STREAM,
          toBlock: 20,
          events: [
            ev('StakePlaced', 11, { user: ALICE, position: 0n, amount: ETH }),
            // attestation from an address outside the committee: FK violation
            ev('AttestSubmitted', 12, { oracle: addr(0xbad), isAboveThreshold: true }),
          ],
        }),
        repo.isForeignKeyViolation,
      );
      assert.equal(await repo.getCheckpoint(STREAM), 10);
      assert.equal((await repo.listStakesByMarket(1)).length, 0);
    });
  });

  describe('queries', () => {
    test('catalogue filters, active markets and pool totals', async () => {
      await createRepAndDraft();
      await repo.ingestBlockRange({
        stream: STREAM,
        toBlock: 11,
        events: [marketCreated(10), ev('StakePlaced', 11, { user: ALICE, position: 'AGAINST', amount: 2n * ETH })],
      });
      assert.equal((await repo.listMarkets({ states: ['OPEN'] })).length, 1);
      assert.equal((await repo.listMarkets({ states: ['RESOLVED'] })).length, 0);
      assert.equal((await repo.listMarkets({ search: 'study room' })).length, 1);
      // LIKE wildcards in the search text are matched literally
      for (const search of ['%', '_', 'study%room', '\\']) {
        assert.equal((await repo.listMarkets({ search })).length, 0, search);
      }
      const [active] = await repo.listActiveMarkets();
      assert.equal(active.contractAddress, MARKET);
      const [totals] = await repo.listPoolTotals();
      assert.deepEqual(totals, {
        marketId: active.id,
        totalInFavor: '0',
        totalAgainst: (2n * ETH).toString(),
        totalPool: (2n * ETH).toString(),
        participants: 1,
      });
    });

    test('checkpoint never moves backwards', async () => {
      assert.equal(await repo.getCheckpoint(STREAM), null);
      assert.equal(await repo.saveCheckpoint(STREAM, 100), 100);
      assert.equal(await repo.saveCheckpoint(STREAM, 90), 100);
    });
  });
}
