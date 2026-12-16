// Environment and deployment file helpers (src/config).
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { env, requiredEnv } from '../../src/config/env.js';
import { findDeployment, readDeployment } from '../../src/config/deployment.js';

const dir = mkdtempSync(path.join(tmpdir(), 'pm-config-'));
const saved = { ...process.env };
after(() => {
  rmSync(dir, { recursive: true, force: true });
  process.env = saved;
});

test('env: value, fallback, or an error when both are missing', () => {
  process.env.PM_TEST_VALUE = 'x';
  assert.equal(env('PM_TEST_VALUE', 'y'), 'x');
  assert.equal(env('PM_TEST_MISSING', 'y'), 'y');
  assert.throws(() => env('PM_TEST_MISSING'), /Missing environment variable PM_TEST_MISSING/);
});

test('requiredEnv: refuses missing and empty values', () => {
  process.env.PM_TEST_KEY = 'secret';
  assert.equal(requiredEnv('PM_TEST_KEY'), 'secret');
  process.env.PM_TEST_KEY = '';
  assert.throws(() => requiredEnv('PM_TEST_KEY'), /Missing environment variable PM_TEST_KEY/);
});

test('deployment: DEPLOYMENT_FILE first, then the fallbacks, null if none exists', () => {
  const a = path.join(dir, 'a.json');
  const b = path.join(dir, 'b.json');
  writeFileSync(a, JSON.stringify({ marketFactory: '0xa' }));
  writeFileSync(b, JSON.stringify({ marketFactory: '0xb' }));
  const missing = path.join(dir, 'missing.json');

  delete process.env.DEPLOYMENT_FILE;
  assert.equal(findDeployment({ fallbacks: [missing] }), null);
  assert.equal(findDeployment({ fallbacks: [missing, b] }).marketFactory, '0xb');
  process.env.DEPLOYMENT_FILE = a;
  assert.equal(findDeployment({ fallbacks: [b] }).marketFactory, '0xa');
  process.env.DEPLOYMENT_FILE = missing;
  assert.equal(findDeployment({ fallbacks: [b] }).marketFactory, '0xb');
  assert.equal(readDeployment(a).marketFactory, '0xa');
  assert.throws(() => readDeployment(missing));
});
