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

async function applyWhitelist(factory, address, enabled = true) {
  if (!isAddress(address)) throw new Error(`Invalid address ${address}`);
  const target = getAddress(address);
  if ((await factory.isWhitelistedRepresentative(target)) === enabled) {
    console.log(`${target} is already ${enabled ? 'whitelisted' : 'not whitelisted'}`);
    return;
  }
  await (await factory.setRepresentativeStatus(target, enabled)).wait();
  console.log(`${target} ${enabled ? 'whitelisted' : 'removed'} on MarketFactory ${await factory.getAddress()}`);
}

async function whitelist(address, enabled = true) {
  const { provider, factory } = await adminFactory();
  try {
    await applyWhitelist(factory, address, enabled);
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

// Demo accounts for the local stack. Oracle wallets are read from the deployed
// MarketFactory registry, so the database always follows the contracts; the
// representative and the students use the standard Hardhat accounts #4-#9.
const ORACLE_DEMO = [
  { email: 'oracolo1@poliba.it', first: 'Olga', last: 'Oracolo' },
  { email: 'oracolo2@poliba.it', first: 'Oscar', last: 'Oracolo' },
  { email: 'oracolo3@poliba.it', first: 'Ottavia', last: 'Oracolo' },
];
const STUDENT_DEMO = [
  { email: 'studente1@poliba.it', first: 'Sara', last: 'Studente', account: 5 },
  { email: 'studente2@poliba.it', first: 'Simone', last: 'Studente', account: 6 },
  { email: 'studente3@poliba.it', first: 'Sofia', last: 'Studente', account: 7 },
  { email: 'studente4@poliba.it', first: 'Stefano', last: 'Studente', account: 8 },
  { email: 'studente5@poliba.it', first: 'Silvia', last: 'Studente', account: 9 },
];
const DEMO_PASSWORD = '12345678';
const DEPARTMENTS = ['DEI', 'DMMM', 'DIF', 'DICATECH', 'ARCOD'];

// Random, balanced order of the departments: the first five demo users get all
// five departments, the next ones start a new cycle. Existing users keep the
// department they already have, so restarts do not shuffle it.
function shuffledDepartments() {
  const list = [...DEPARTMENTS];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

async function seed() {
  const { provider, chainId, factory } = await adminFactory();
  try {
    if (chainId !== HARDHAT_CHAIN_ID) throw new Error('seed only runs on the local Hardhat chain');

    const oracles = (await factory.getOracleRegistry()).map((address) => getAddress(address));
    if (new Set(oracles.map((address) => address.toLowerCase())).size !== 3) {
      throw new Error('MarketFactory oracle registry must contain 3 distinct addresses');
    }
    const representative = hardhatAccount(4).address;

    // Oracle wallets come from the contract, the others from the Hardhat mnemonic.
    const DEMO = [
      ...ORACLE_DEMO.map((d, i) => ({ ...d, role: 'ORACLE_ADMIN', account: i + 1, wallet: oracles[i] })),
      {
        email: 'rappresentante@poliba.it',
        first: 'Rita',
        last: 'Rappresentante',
        role: 'REPRESENTATIVE',
        account: 4,
        wallet: representative,
      },
      ...STUDENT_DEMO.map((d) => ({ ...d, role: 'STUDENT', wallet: hardhatAccount(d.account).address })),
    ];

    console.log(`MarketFactory admin: ${getAddress(await factory.admin())}`);
    console.log(`Oracle registry from contracts: ${oracles.join(', ')}`);
    console.log('');

    const departments = shuffledDepartments();
    for (const [i, d] of DEMO.entries()) {
      let user = await repo.findUserByEmail(d.email);
      const department = user?.department ?? departments[i % departments.length];
      let created = false;

      if (!user) {
        user = await repo.createUser({
          firstName: d.first,
          lastName: d.last,
          studentId: `DEMO-${String(i + 1).padStart(3, '0')}`,
          email: d.email,
          passwordHash: hashPassword(DEMO_PASSWORD),
          role: d.role,
          department,
          walletAddress: d.wallet,
        });
        created = true;
      } else {
        user = await repo.updateUserAccess(user.id, {
          role: d.role,
          department,
          passwordHash: hashPassword(DEMO_PASSWORD),
        });
      }

      const owner = await repo.findUserByWallet(d.wallet);
      if (owner && owner.id !== user.id) {
        console.warn(`${d.email.padEnd(26)} wallet #${d.account} already paired to ${owner.email}: not paired`);
      } else if (user.walletAddress?.toLowerCase() !== d.wallet.toLowerCase()) {
        user = await repo.pairWallet(user.id, d.wallet);
      }

      console.log(
        `${d.email.padEnd(26)} ${d.role.padEnd(15)} ${department.padEnd(9)} wallet #${d.account} ${d.wallet}${created ? ' (created)' : ''}`,
      );
    }

    await applyWhitelist(factory, representative, true);
    console.log(`\nPassword of every demo account: ${DEMO_PASSWORD}`);
  } finally {
    provider.destroy();
  }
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
