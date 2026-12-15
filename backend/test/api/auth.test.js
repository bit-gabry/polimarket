// Integration tests of the authentication routes (REST, SIWE, CORS) against a
// real PostgreSQL and Redis. Use dedicated test databases.
//   TEST_DATABASE_URL=postgres://user:password@localhost:5432/polimarket_test \
//   TEST_REDIS_URL=redis://localhost:6379/15 npm test
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

const dbUrl = process.env.TEST_DATABASE_URL;
const redisUrl = process.env.TEST_REDIS_URL;

describe('auth API', { skip: !(dbUrl && redisUrl) && 'set TEST_DATABASE_URL and TEST_REDIS_URL to run them' }, () => {
  let base;
  let server;
  let repo;
  let cache;
  let ethers;
  let SiweMessage;
  const wallet = () => ethers.Wallet.createRandom();

  const call = async (method, path, { body, token, origin } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(token && { authorization: `Bearer ${token}` }),
        ...(origin && { origin }),
      },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, json: await res.json().catch(() => null), headers: res.headers };
  };

  const siwe = async (w, { token, domain = 'localhost', chainId = 31337 } = {}) => {
    const { json } = await call('GET', '/auth/nonce', { token });
    const message = new SiweMessage({
      domain, address: w.address, uri: `http://${domain}`, version: '1', chainId, nonce: json.nonce,
    }).prepareMessage();
    return { message, signature: await w.signMessage(message) };
  };

  let seq = 0;
  const tag = `${process.pid}-${Date.now()}`;
  const student = () => {
    seq += 1;
    return { first_name: 'Mario', last_name: 'Rossi', student_id: `S${tag}-${seq}`, email: `m${tag}-${seq}@poliba.it`, password: 'password123' };
  };

  before(async () => {
    process.env.DATABASE_URL = dbUrl;
    process.env.REDIS_URL = redisUrl;
    delete process.env.JWT_SECRET;
    delete process.env.FRONTEND_ORIGINS;
    const { runner } = await import('node-pg-migrate');
    await runner({ databaseUrl: dbUrl, dir: 'db/migrations', direction: 'up', migrationsTable: 'pgmigrations', log: () => {} });
    repo = await import('../../src/repositories/index.js');
    cache = await import('../../src/redis/index.js');
    ethers = await import('ethers');
    ({ SiweMessage } = await import('siwe'));
    const { default: app } = await import('../../src/app.js');
    server = app.listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    server?.close();
    await cache?.closeRedis();
    await repo?.closePool();
  });

  test('registration validates types and password length', async () => {
    assert.equal((await call('POST', '/auth/register', { body: { ...student(), password: 'short' } })).status, 400);
    assert.equal((await call('POST', '/auth/register', { body: { ...student(), first_name: 42 } })).status, 400);
    assert.equal((await call('POST', '/auth/register', { body: { ...student(), email: '   ' } })).status, 400);
    const ok = await call('POST', '/auth/register', { body: student() });
    assert.equal(ok.status, 201);
    assert.equal(ok.json.user.role, 'STUDENT');
    assert.equal(ok.json.user.passwordHash, undefined);
  });

  test('a token signed with the old hard-coded secret is rejected', async () => {
    const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const unsigned = `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ id: 1, role: 'ORACLE_ADMIN' })}`;
    const sig = createHmac('sha256', 'dev-secret-change-me').update(unsigned).digest('base64url');
    assert.equal((await call('GET', '/users/me', { token: `${unsigned}.${sig}` })).status, 401);
  });

  test('SIWE: pairing and login work for the frontend domain and chain', async () => {
    const { json } = await call('POST', '/auth/register', { body: student() });
    const w = wallet();
    const paired = await call('POST', '/auth/siwe/pair', { body: await siwe(w, { token: json.token }), token: json.token });
    assert.equal(paired.status, 200);
    assert.equal(paired.json.user.walletAddress, w.address.toLowerCase());
    const login = await call('POST', '/auth/siwe/login', { body: await siwe(w) });
    assert.equal(login.status, 200);
    assert.equal(login.json.user.id, json.user.id);
  });

  test('registration accepts role and department and blocks a reused wallet', async () => {
    const w = wallet();
    const proof = await siwe(w);
    const body = {
      ...student(),
      role: 'REPRESENTATIVE',
      department: 'DMMM',
      wallet_address: w.address,
      siwe_message: proof.message,
      siwe_signature: proof.signature,
    };
    const created = await call('POST', '/auth/register', { body });
    assert.equal(created.status, 201);
    assert.equal(created.json.user.role, 'REPRESENTATIVE');
    assert.equal(created.json.user.department, 'DMMM');
    assert.equal(created.json.user.walletAddress, w.address.toLowerCase());

    const reusedProof = await siwe(w);
    const reused = await call('POST', '/auth/register', {
      body: {
        ...student(),
        wallet_address: w.address,
        siwe_message: reusedProof.message,
        siwe_signature: reusedProof.signature,
      },
    });
    assert.equal(reused.status, 409);
    assert.match(reused.json.error, /already registered/);

    const invalidDepartment = await call('POST', '/auth/register', {
      body: { ...student(), department: 'NOPE' },
    });
    assert.equal(invalidDepartment.status, 400);
  });

  test('SIWE: messages for another domain or chain are rejected', async () => {
    const { json } = await call('POST', '/auth/register', { body: student() });
    const w = wallet();
    await call('POST', '/auth/siwe/pair', { body: await siwe(w, { token: json.token }), token: json.token });
    const otherDomain = await call('POST', '/auth/siwe/login', { body: await siwe(w, { domain: 'evil.example' }) });
    assert.equal(otherDomain.status, 401);
    assert.match(otherDomain.json.error, /another domain/);
    const otherChain = await call('POST', '/auth/siwe/login', { body: await siwe(w, { chainId: 1 }) });
    assert.equal(otherChain.status, 401);
  });

  test('SIWE routes answer 400 when the request has no body at all', async () => {
    const { json } = await call('POST', '/auth/register', { body: student() });
    for (const [path, token] of [['/auth/siwe/login'], ['/auth/siwe/pair', json.token]]) {
      // no content-type and no body: express.json() leaves req.body undefined
      const res = await fetch(base + path, { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {} });
      assert.equal(res.status, 400, path);
      assert.equal((await res.json()).error, 'message and signature are required');
    }
  });

  test('CORS allows only the frontend origins', async () => {
    const ok = await call('GET', '/health', { origin: 'http://localhost' });
    assert.equal(ok.headers.get('access-control-allow-origin'), 'http://localhost');
    const evil = await call('GET', '/health', { origin: 'https://evil.example' });
    assert.equal(evil.headers.get('access-control-allow-origin'), null);
  });
});
