// Administration commands that have no API on purpose: roles and the on-chain
// whitelist are decided by the university, not by the users themselves.
//
//   npm run admin -- set-role <email> <STUDENT|REPRESENTATIVE|ORACLE_ADMIN>
//   npm run admin -- whitelist <address> [--remove]
//   npm run admin -- promote-representative <email>   (role + whitelist of the paired wallet)
//   npm run admin -- seed                              (demo accounts, local Hardhat only)
//
// With docker-compose: docker compose exec backend node scripts/admin.js <command> ...
//
// Environment: DATABASE_URL, RPC_URL, DEPLOYMENT_FILE (or FACTORY_ADDRESS),
// ADMIN_PRIVATE_KEY (the MarketFactory admin; on Hardhat it defaults to account #0).
import 'dotenv/config';
import crypto from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { Contract, HDNodeWallet, JsonRpcProvider, Wallet, getAddress, isAddress } from 'ethers';
import * as repo from '../src/repositories/index.js';

const HARDHAT_CHAIN_ID = 31337n;
const HARDHAT_MNEMONIC = 'test test test test test test test test test test test junk';
const ROLES = ['STUDENT', 'REPRESENTATIVE', 'ORACLE_ADMIN'];
const shared = (p) => new URL(`../../shared/${p}`, import.meta.url);

const hardhatAccount = (i) => HDNodeWallet.fromPhrase(HARDHAT_MNEMONIC, undefined, `m/44'/60'/0'/0/${i}`);

// Same format as the API (routes/auth.js): scrypt, "salt:hash" in hex
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
}

function factoryAddress() {
  if (process.env.FACTORY_ADDRESS) return process.env.FACTORY_ADDRESS;
  const file = process.env.DEPLOYMENT_FILE ?? shared('deployments/localhost.json');
  if (!existsSync(file)) throw new Error('Set DEPLOYMENT_FILE or FACTORY_ADDRESS');
  return JSON.parse(readFileSync(file, 'utf8')).marketFactory;
}

async function adminFactory() {
  const provider = new JsonRpcProvider(process.env.RPC_URL ?? 'http://localhost:8545', undefined, { cacheTimeout: -1 });
  const { chainId } = await provider.getNetwork();
  let key = process.env.ADMIN_PRIVATE_KEY;
  if (!key) {
    if (chainId !== HARDHAT_CHAIN_ID) throw new Error('Set ADMIN_PRIVATE_KEY (the MarketFactory admin)');
    key = hardhatAccount(0).privateKey;
  }
  const abi = JSON.parse(readFileSync(shared('abis/MarketFactory.json'), 'utf8'));
  return { provider, chainId, factory: new Contract(factoryAddress(), abi, new Wallet(key, provider)) };
}

async function userByEmail(email) {
  const user = await repo.findUserByEmail(email);
  if (!user) throw new Error(`No user with e-mail ${email}`);
  return user;
}

async function setRole(email, role) {
  if (!ROLES.includes(role)) throw new Error(`Role must be one of ${ROLES.join(', ')}`);
  const user = await userByEmail(email);
  await repo.setUserRole(user.id, role);
  console.log(`${email}: ${user.role} -> ${role} (the user must log in again)`);
}

async function whitelist(address, enabled = true) {
  if (!isAddress(address)) throw new Error(`Invalid address ${address}`);
  const { provider, factory } = await adminFactory();
  try {
    if ((await factory.isWhitelistedRepresentative(address)) === enabled) {
      console.log(`${getAddress(address)} is already ${enabled ? 'whitelisted' : 'not whitelisted'}`);
      return;
    }
    await (await factory.setRepresentativeStatus(address, enabled)).wait();
    console.log(`${getAddress(address)} ${enabled ? 'whitelisted' : 'removed'} on MarketFactory ${await factory.getAddress()}`);
  } finally {
    provider.destroy();
  }
}

async function promoteRepresentative(email) {
  const user = await userByEmail(email);
  if (!user.walletAddress) throw new Error(`${email} has no paired wallet: pair it from the profile page first`);
  await setRole(email, 'REPRESENTATIVE');
  await whitelist(user.walletAddress, true);
}

// Demo accounts for the local stack, matching the Hardhat accounts used by the
// deployment: oracles #1-#3 (the committee), representative #4, students #5-#6.
const DEMO = [
  { email: 'oracolo1@poliba.it', first: 'Olga', last: 'Oracolo', role: 'ORACLE_ADMIN', account: 1 },
  { email: 'oracolo2@poliba.it', first: 'Oscar', last: 'Oracolo', role: 'ORACLE_ADMIN', account: 2 },
  { email: 'oracolo3@poliba.it', first: 'Ottavia', last: 'Oracolo', role: 'ORACLE_ADMIN', account: 3 },
  { email: 'rappresentante@poliba.it', first: 'Rita', last: 'Rappresentante', role: 'REPRESENTATIVE', account: 4 },
  { email: 'studente1@poliba.it', first: 'Sara', last: 'Studente', role: 'STUDENT', account: 5 },
  { email: 'studente2@poliba.it', first: 'Simone', last: 'Studente', role: 'STUDENT', account: 6 },
];
const DEMO_PASSWORD = 'password123';

async function seed() {
  const { provider, chainId } = await adminFactory();
  provider.destroy();
  if (chainId !== HARDHAT_CHAIN_ID) throw new Error('seed only runs on the local Hardhat chain');
  for (const [i, d] of DEMO.entries()) {
    const wallet = hardhatAccount(d.account).address;
    let user = await repo.findUserByEmail(d.email);
    if (!user) {
      user = await repo.createUser({
        firstName: d.first,
        lastName: d.last,
        studentId: `DEMO-${String(i + 1).padStart(3, '0')}`,
        email: d.email,
        passwordHash: hashPassword(DEMO_PASSWORD),
        role: d.role,
      });
    }
    const owner = await repo.findUserByWallet(wallet);
    if (owner && owner.id !== user.id) {
      console.warn(`${d.email.padEnd(26)} wallet #${d.account} already paired to ${owner.email}: not paired`);
      continue;
    }
    if (!user.walletAddress) await repo.pairWallet(user.id, wallet);
    console.log(`${d.email.padEnd(26)} ${d.role.padEnd(15)} wallet #${d.account} ${wallet}`);
  }
  await whitelist(hardhatAccount(4).address, true);
  console.log(`\nPassword of every demo account: ${DEMO_PASSWORD}`);
}

const [command, ...args] = process.argv.slice(2);
const commands = {
  'set-role': () => setRole(args[0], args[1]),
  whitelist: () => whitelist(args[0], !args.includes('--remove')),
  'promote-representative': () => promoteRepresentative(args[0]),
  seed,
};

try {
  if (!commands[command]) {
    console.log('Commands: set-role <email> <role> | whitelist <address> [--remove] | promote-representative <email> | seed');
    process.exitCode = command ? 1 : 0;
  } else {
    await commands[command]();
  }
} catch (err) {
  console.error(err.shortMessage ?? err.message);
  process.exitCode = 1;
} finally {
  await repo.closePool();
}
