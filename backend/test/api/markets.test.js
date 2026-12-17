// Integration tests of the market routes and of the API error handling,
// against a real PostgreSQL and Redis (dedicated test databases).
//   TEST_DATABASE_URL=postgres://user:password@localhost:5432/polimarket_test \
//   TEST_REDIS_URL=redis://localhost:6379/15 npm test
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const dbUrl = process.env.TEST_DATABASE_URL;
const redisUrl = process.env.TEST_REDIS_URL;

describe('markets API', { skip: !(dbUrl && redisUrl) && 'set TEST_DATABASE_URL and TEST_REDIS_URL to run them' }, () => {
  const STRATEGY = '0x5fbdb2315678afecb367f032d93f642f64180aa3';
  const FACTORY = '0xe7f1725e7734ce288f8367e1bb143e90bb3f0512';
  const tag = `${process.pid}-${Date.now()}`;
  let base;
  let server;
  let repo;
  let cache;
  let token;

  const call = async (method, urlPath, { body, raw, auth = true } = {}) => {
    const res = await fetch(base + urlPath, {
      method,
      headers: { 'content-type': 'application/json', ...(auth && token && { authorization: `Bearer ${token}` }) },
      body: raw ?? (body && JSON.stringify(body)),
    });
    return { status: res.status, json: await res.json().catch(() => null) };
  };

  const inHours = (h) => new Date(Date.now() + h * 3_600_000).toISOString();
  let n = 0;
  const draft = (overrides = {}) => {
    n += 1;
    return {
      title: `Study room open ${tag}-${n}`,
      description: 'Evening opening of the study rooms during the exam session',
      target_threshold: 7000,
      strategy_address: STRATEGY,
      deadline: inHours(1),
      trial_start: inHours(2),
      trial_end: inHours(3),
      resolution_deadline: inHours(4),
      ...overrides,
    };
  };

  before(async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'pm-'));
    const file = path.join(dir, 'localhost.json');
    writeFileSync(file, JSON.stringify({ chainId: 31337, marketFactory: FACTORY, parimutuelStrategy: STRATEGY }));
    Object.assign(process.env, { DATABASE_URL: dbUrl, REDIS_URL: redisUrl, DEPLOYMENT_FILE: file });
    delete process.env.STRATEGY_ADDRESSES;

    const { runner } = await import('node-pg-migrate');
    await runner({ databaseUrl: dbUrl, dir: 'db/migrations', direction: 'up', migrationsTable: 'pgmigrations', log: () => {} });
    repo = await import('../../src/repositories/index.js');
    cache = await import('../../src/redis/index.js');
    const { default: app } = await import('../../src/app.js');
    server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${server.address().port}`;

    const rep = { first_name: 'Rita', last_name: 'Rap', student_id: `R${tag}`, email: `r${tag}@poliba.it`, password: 'password123' };
    const { json } = await call('POST', '/auth/register', { body: rep, auth: false });
    await repo.setUserRole(json.user.id, 'REPRESENTATIVE');
    token = (await call('POST', '/auth/login', { body: { email: rep.email, password: rep.password }, auth: false })).json.token;
  });

  after(async () => {
    server?.close();
    await cache?.closeRedis();
    await repo?.closePool();
  });

  test('GET /config gives the frontend the chain and the contracts', async () => {
    const { status, json } = await call('GET', '/config');
    assert.equal(status, 200);
    assert.equal(json.chainId, 31337);
    assert.equal(json.marketFactory, FACTORY);
    assert.equal(json.parimutuelStrategy, STRATEGY);
  });

  test('GET /markets validates limit and offset', async () => {
    for (const q of ['limit=-1', 'limit=abc', 'limit=0', 'limit=101', 'offset=-5', 'offset=1.5']) {
      assert.equal((await call('GET', `/markets?${q}`)).status, 400, q);
    }
    assert.equal((await call('GET', '/markets?limit=100&offset=0')).status, 200);
  });

  test('POST /markets accepts a valid draft', async () => {
    const { status, json } = await call('POST', '/markets', { body: draft() });
    assert.equal(status, 201);
    assert.equal(json.draft.strategyAddress, STRATEGY);
    assert.match(json.draft.metadataHash, /^0x[0-9a-f]{64}$/);
  });

  test('POST /markets rejects drafts the factory would refuse', async () => {
    const bad = {
      'zero strategy': { strategy_address: '0x0000000000000000000000000000000000000000' },
      'unknown strategy': { strategy_address: '0x1111111111111111111111111111111111111111' },
      'deadline in the past': { deadline: inHours(-1), trial_start: inHours(-1) },
      'trial before deadline': { trial_start: inHours(0.5) },
      'trial end before start': { trial_end: inHours(2) },
      'resolution before trial end': { resolution_deadline: inHours(3) },
      'invalid date': { deadline: 'tomorrow' },
      'numeric title': { title: 42 },
      'blank description': { description: '   ' },
      'threshold over 100%': { target_threshold: 10_001 },
      'fractional threshold': { target_threshold: 70.5 },
    };
    for (const [name, overrides] of Object.entries(bad)) {
      const { status, json } = await call('POST', '/markets', { body: draft(overrides) });
      assert.equal(status, 400, `${name}: ${JSON.stringify(json)}`);
    }
  });

  test('POST /markets stores the category and GET /markets filters by it', async () => {
    const plain = await call('POST', '/markets', { body: draft() });
    assert.equal(plain.json.draft.category, 'studio', 'default category');
    const mensa = await call('POST', '/markets', { body: draft({ category: 'mensa' }) });
    assert.equal(mensa.status, 201);
    assert.equal(mensa.json.draft.category, 'mensa');
    for (const category of ['cucina', 42, '']) {
      assert.equal((await call('POST', '/markets', { body: draft({ category }) })).status, 400, String(category));
    }

    // project the mensa draft as a deployed market, as the ingestion would
    const d = mensa.json.draft;
    const marketAddress = `0x${tag.replace(/\D/g, '').slice(-12).padStart(40, 'c')}`;
    await repo.createMarketFromEvent({
      marketAddress,
      creator: '0x' + 'a'.repeat(40),
      metadataHash: d.metadataHash,
      strategy: STRATEGY,
      deadline: new Date(d.deadline),
      trialStart: new Date(d.trialStart),
      trialEnd: new Date(d.trialEnd),
      resolutionDeadline: new Date(d.resolutionDeadline),
      oracles: ['0x' + '1'.repeat(40), '0x' + '2'.repeat(40), '0x' + '3'.repeat(40)],
      txHash: '0x' + 'd'.repeat(64),
      blockNumber: 1,
    });

    const filtered = await call('GET', '/markets?category=mensa&limit=100');
    assert.equal(filtered.status, 200);
    assert.ok(filtered.json.markets.some((m) => m.contractAddress === marketAddress));
    assert.ok(filtered.json.markets.every((m) => m.category === 'mensa'));
    assert.equal((await call('GET', '/markets?category=cucina')).status, 400);
  });

  test('GET /markets/activity lists the latest stakes of every market, newest first', async () => {
    const base = Date.now() * 100; // block numbers above those of earlier runs
    const hex = (n) => `0x${n.toString(16).padStart(64, '0')}`;
    const deploy = async (n) => {
      const { json } = await call('POST', '/markets', { body: draft() });
      const d = json.draft;
      const address = `0x${String(n).padStart(4, '0')}${tag.replace(/\D/g, '').slice(-12).padStart(36, 'e')}`;
      await repo.createMarketFromEvent({
        marketAddress: address,
        creator: '0x' + 'a'.repeat(40),
        metadataHash: d.metadataHash,
        strategy: STRATEGY,
        deadline: new Date(d.deadline),
        trialStart: new Date(d.trialStart),
        trialEnd: new Date(d.trialEnd),
        resolutionDeadline: new Date(d.resolutionDeadline),
        oracles: ['0x' + '1'.repeat(40), '0x' + '2'.repeat(40), '0x' + '3'.repeat(40)],
        txHash: hex(base + 1000 + n),
        blockNumber: 1,
      });
      return { address, title: d.title };
    };
    const markets = [await deploy(1), await deploy(2)];
    for (let i = 0; i < 22; i++) {
      await repo.insertStake({
        contractAddress: markets[i % 2].address,
        user: '0x' + 'b'.repeat(40),
        position: i % 2 ? 'AGAINST' : 'IN_FAVOR',
        amount: String(i + 1),
        txHash: hex(base + i),
        logIndex: 0,
        blockNumber: base + i,
        blockTime: new Date(),
      });
    }

    const { status, json } = await call('GET', '/markets/activity');
    assert.equal(status, 200);
    assert.equal(json.stakes.length, 20, 'at most 20 stakes');
    assert.deepEqual(
      json.stakes.slice(0, 2).map((s) => [Number(s.blockNumber), s.marketTitle, s.outcome, s.amount]),
      [
        [base + 21, markets[1].title, 'AGAINST', '22'],
        [base + 20, markets[0].title, 'IN_FAVOR', '21'],
      ],
    );
    assert.equal((await call('GET', '/markets/activity?limit=5')).json.stakes.length, 5);
    for (const q of ['limit=0', 'limit=21', 'limit=abc']) {
      assert.equal((await call('GET', `/markets/activity?${q}`)).status, 400, q);
    }
  });

  test('GET /users/me/movements needs a login and is empty without a paired wallet', async () => {
    assert.equal((await call('GET', '/users/me/movements', { auth: false })).status, 401);
    const { status, json } = await call('GET', '/users/me/movements');
    assert.equal(status, 200);
    assert.deepEqual(json.movements, []);
  });

  test('GET /oracle/markets validates the state filter before anything else', async () => {
    const oracle = { first_name: 'Olga', last_name: 'Oracolo', student_id: `O${tag}`, email: `o${tag}@poliba.it`, password: 'password123' };
    const { json } = await call('POST', '/auth/register', { body: oracle, auth: false });
    await repo.setUserRole(json.user.id, 'ORACLE_ADMIN');
    const oracleToken = (await call('POST', '/auth/login', { body: oracle, auth: false })).json.token;
    const get = async (query) => {
      const res = await fetch(`${base}/oracle/markets${query}`, { headers: { authorization: `Bearer ${oracleToken}` } });
      return { status: res.status, error: (await res.json()).error };
    };
    assert.deepEqual(await get('?state=FOO'), { status: 400, error: 'Invalid state filter' });
    assert.deepEqual(await get('?state=PENDING'), { status: 400, error: 'Pair an Ethereum wallet before accessing oracle markets' });
  });

  test('errors are JSON: malformed body and unknown route', async () => {
    const malformed = await call('POST', '/auth/login', { raw: '{bad json' });
    assert.equal(malformed.status, 400);
    assert.equal(malformed.json.error, 'Malformed JSON body');
    const missing = await call('GET', '/nope');
    assert.equal(missing.status, 404);
    assert.equal(missing.json.error, 'Not found');
  });
});
