// Seed of demo markets for the local platform (NOT in real time).
//
// Creates 12 markets in one go:
//   - 8 OPEN      (bets open, deadline in the future)
//   - 3 PENDING   (bets closed, awaiting the outcome)
//   - 1 CANCELLED (cancelled due to timeout)
//
// Proposals are saved in PostgreSQL and markets are actually deployed
// on Hardhat through MarketFactory.createMarket(). The ingestion engine
// then projects events, states, and stakes into the database and Redis.
//
// Usage (Docker stack running):
//   docker compose cp backend/scripts/seed-markets.js backend:/app/scripts/seed-markets.js
//   docker compose exec backend node scripts/seed-markets.js
//
// Options:
//   --force    ignore the check on already created demo markets and add a
//              new batch of 12 markets
//
// Optional variables:
//   RPC_URL=http://blockchain:8545
//   DEPLOYMENT_FILE=/deployments/localhost.json
//   MARKET_REFRESH_MS=1000       ingestion/DB polling
//   SHORT_DEADLINE_SECONDS=25    wait before closing the short demo markets
//   CANCEL_DELAY_SECONDS=10      wait, after the trial ends, before cancelling
//
// Works only on Hardhat (chainId 31337): uses test accounts #0-#9.

import 'dotenv/config';
import { Contract, JsonRpcProvider, Wallet, getAddress, parseEther } from 'ethers';
import * as repo from '../src/repositories/index.js';
import { CAMPUS_MARKET_ABI, MARKET_FACTORY_ABI } from '../src/ingestion/adapter/abis.js';
import { DEFAULT_RPC_URL } from '../src/config/constants.js';
import { LOCAL_DEPLOYMENT_FILES, findDeployment } from '../src/config/deployment.js';
import { proposalMetadataHash } from '../src/domain/proposal.js';
import { assertHardhat, hardhatAccount } from './lib/hardhat.js';
import { shortAddress, truncate, waitFor as poll, waitForChainTime as waitForChainClock } from './lib/helpers.js';

const SEED_TAG = '[seed-markets]';
const MARKETS_PER_BATCH = 12;
const REPRESENTATIVE_EMAIL = 'rappresentante@poliba.it';
// The trial ends one minute after the market closes.
const TRIAL_DURATION_SECONDS = 60;

const config = {
  rpcUrl: process.env.RPC_URL ?? DEFAULT_RPC_URL,
  refreshMs: Math.max(200, Number(process.env.MARKET_REFRESH_MS ?? 1000)),
  shortDeadlineSeconds: Math.max(10, Number(process.env.SHORT_DEADLINE_SECONDS ?? 25)),
  cancelDelaySeconds: Math.max(5, Number(process.env.CANCEL_DELAY_SECONDS ?? 10)),
  force: process.argv.slice(2).includes('--force'),
};

/** Deployment JSON: DEPLOYMENT_FILE, then blockchain/, then shared/. */
function loadDeployment() {
  const deployment = findDeployment({ fallbacks: LOCAL_DEPLOYMENT_FILES });
  if (!deployment) throw new Error('Deployment not found: set DEPLOYMENT_FILE');
  return deployment;
}

function formatDate(value) {
  return new Date(Number(value) * 1000).toISOString().replace('T', ' ').slice(0, 16);
}

async function mine(blocks = 1) {
  for (let i = 0; i < blocks; i += 1) {
    await provider.send('evm_mine', []);
  }
}

async function chainNow() {
  return (await provider.getBlock('latest')).timestamp;
}

const waitForChainTime = (timestamp) => waitForChainClock(provider, timestamp);

/** Polls fn() until it returns a truthy value; throws after timeoutMs. */
const waitFor = (label, fn, timeoutMs = 120_000) =>
  poll(label, fn, { timeoutMs, intervalMs: config.refreshMs, timeoutMessage: (l) => `Timeout waiting for: ${l}` });

// low pollingInterval: on Hardhat blocks are immediate and tx.wait() must not
// wait the default 4 seconds between two queries.
const provider = new JsonRpcProvider(config.rpcUrl, undefined, { cacheTimeout: -1, pollingInterval: 100 });

// 8 active markets. Deadlines are deliberately far away.
const OPEN_MARKETS = [
  {
    title: 'Increase study stations in the central library',
    category: 'biblioteca',
    threshold: 7000,
  },
  {
    title: 'Extend canteen opening hours until 9:00 PM',
    category: 'mensa',
    threshold: 6500,
  },
  {
    title: 'Free shuttle between Campus Orabona and the central station',
    category: 'trasporti',
    threshold: 6000,
  },
  {
    title: 'Install e-bike charging stations in every department',
    category: 'trasporti',
    threshold: 5500,
  },
  {
    title: 'Open a night study room in the DEI building',
    category: 'studio',
    threshold: 7000,
  },
  {
    title: 'Reduce meal prices by 20% in the Engineering canteen',
    category: 'mensa',
    threshold: 7500,
  },
  {
    title: 'New subsidized beds for out-of-town students',
    category: 'residenze',
    threshold: 6500,
  },
  {
    title: 'Week of inter-departmental sports events',
    category: 'eventi',
    threshold: 5000,
  },
];

// 3 markets with closed betting: after the deadline they become PENDING.
const CLOSED_MARKETS = [
  {
    title: 'High-density Wi-Fi in DMMM classrooms',
    category: 'studio',
    threshold: 6000,
  },
  {
    title: 'Free water dispensers in all corridors',
    category: 'eventi',
    threshold: 5500,
  },
  {
    title: 'Expand the campus green spaces',
    category: 'residenze',
    threshold: 6500,
  },
];

// 1 market that will be closed and then cancelled due to timeout.
const CANCELLED_MARKET = {
  title: 'Extend the meal plan validity through the summer',
  category: 'mensa',
  threshold: 7000,
};

/**
 * @typedef {{ kind: 'open'|'closed'|'cancelled', title: string, description: string,
 *             category: string, threshold: number, deadline: number, trialStart: number,
 *             trialEnd: number, resolutionDeadline: number,
 *             metadataHash: string, address?: string, contract?: Contract,
 *             marketId?: number, state?: string }} SeedMarket
 */

/**
 * Text and metadata hash of a demo proposal. The hash follows the platform rule
 * (domain/proposal.js), so the frontend integrity check recognises the text.
 * From the second batch (--force) the description carries the batch number:
 * equal texts would give equal hashes, which must be unique.
 */
function proposal(market, batch) {
  const suffix = batch > 1 ? ` (batch ${batch})` : '';
  const description = `${market.title}: demo market generated by scripts/seed-markets.js ${SEED_TAG}${suffix}`;
  const metadataHash = proposalMetadataHash({ title: market.title, description, targetThreshold: market.threshold });
  return { ...market, description, metadataHash };
}

function buildMarkets(now, batch) {
  const day = 24 * 60 * 60;
  /** @type {SeedMarket[]} */
  const markets = [];

  OPEN_MARKETS.forEach((m, i) => {
    const deadline = now + (3 + i) * day;
    markets.push({
      kind: 'open',
      ...proposal(m, batch),
      deadline,
      trialStart: deadline,
      trialEnd: deadline + TRIAL_DURATION_SECONDS,
      resolutionDeadline: deadline + 4 * day,
    });
  });

  const shortDeadline = now + config.shortDeadlineSeconds;
  CLOSED_MARKETS.forEach((m) => {
    markets.push({
      kind: 'closed',
      ...proposal(m, batch),
      deadline: shortDeadline,
      trialStart: shortDeadline,
      trialEnd: shortDeadline + TRIAL_DURATION_SECONDS,
      resolutionDeadline: shortDeadline + day,
    });
  });

  markets.push({
    kind: 'cancelled',
    ...proposal(CANCELLED_MARKET, batch),
    deadline: shortDeadline,
    trialStart: shortDeadline,
    trialEnd: shortDeadline + TRIAL_DURATION_SECONDS,
    resolutionDeadline: shortDeadline + TRIAL_DURATION_SECONDS + config.cancelDelaySeconds,
  });

  return markets;
}

function findMarketCreated(receipt, factory) {
  for (const log of receipt.logs) {
    try {
      const parsed = factory.interface.parseLog(log);
      if (parsed?.name === 'MarketCreated') return parsed.args.marketAddress;
    } catch {
      // log from another contract
    }
  }
  throw new Error('MarketCreated event not found in the receipt');
}

async function ensureRepresentativeWhitelisted(factory, representativeAddress, adminSigner) {
  if (await factory.isWhitelistedRepresentative(representativeAddress)) return;
  const adminFactory = factory.connect(adminSigner);
  console.log(`[seed] whitelisting representative ${representativeAddress}…`);
  await (await adminFactory.setRepresentativeStatus(representativeAddress, true)).wait();
}

/** Initial stakes: one per side, then a larger third one. */
async function seedStakes(markets, students, representativeAddress, oracles) {
  const forbidden = new Set([
    representativeAddress.toLowerCase(),
    ...oracles.map((a) => a.toLowerCase()),
  ]);
  const stakers = students.filter((w) => !forbidden.has(w.address.toLowerCase()));
  if (stakers.length === 0) throw new Error('No student wallet available for demo stakes');

  let betIndex = 0;
  for (const [i, market] of markets.entries()) {
    const contract = market.contract;
    const bets = [
      { side: 'YES', amount: 0.02 + (i % 4) * 0.01 },
      { side: 'NO', amount: 0.015 + (i % 3) * 0.01 },
      { side: i % 2 === 0 ? 'YES' : 'NO', amount: 0.08 + (i % 5) * 0.02 },
    ];

    for (const bet of bets) {
      const wallet = stakers[betIndex % stakers.length].connect(provider);
      betIndex += 1;
      const value = parseEther(bet.amount.toFixed(3));
      const tx =
        bet.side === 'YES'
          ? await contract.connect(wallet).stakeInFavor({ value })
          : await contract.connect(wallet).stakeAgainst({ value });
      await tx.wait();
    }
  }
  console.log(`[seed] ${betIndex} initial stakes sent (${stakers.length} student wallets)`);
}

async function closeShortMarkets(markets) {
  const short = markets.filter((m) => m.kind !== 'open');
  if (short.length === 0) return;

  console.log(`[seed] waiting for the deadline of the ${short.length} short markets…`);
  await waitForChainTime(short[0].deadline);

  for (const market of short) {
    try {
      await (await market.contract.closeMarket()).wait();
      console.log(`[seed] closed #${market.marketId ?? '?'} ${shortAddress(market.address)}`);
    } catch (err) {
      const message = err.shortMessage ?? err.message;
      if (/not open|invalid state/i.test(message)) {
        console.log(`[seed] already closed #${market.marketId ?? '?'} ${shortAddress(market.address)}`);
      } else {
        throw err;
      }
    }
  }
  await mine(2);
}

async function cancelTimedOutMarket(market) {
  console.log(`[seed] waiting for the resolution deadline of the cancelled market…`);
  await waitForChainTime(market.resolutionDeadline + 1);

  try {
    await (await market.contract.cancelMarketDueToTimeout()).wait();
    console.log(`[seed] cancelled #${market.marketId ?? '?'} ${shortAddress(market.address)}`);
  } catch (err) {
    const message = err.shortMessage ?? err.message;
    if (/invalid state|not pending/i.test(message)) {
      console.log(`[seed] already cancelled #${market.marketId ?? '?'} ${shortAddress(market.address)}`);
    } else {
      throw err;
    }
  }
  await mine(2);
}

async function waitForState(markets) {
  console.log('[seed] waiting for ingestion to project markets and states into the database…');
  for (const market of markets) {
    const row = await waitFor(
      `market ${shortAddress(market.address)} in PostgreSQL`,
      () => repo.findMarketByContractAddress(market.address),
    );
    market.marketId = row.id;

    const expected = market.kind === 'open' ? 'OPEN' : market.kind === 'closed' ? 'PENDING' : 'CANCELLED';
    market.state = await waitFor(
      `state ${expected} for #${row.id}`,
      async () => {
        const current = await repo.findMarketById(row.id);
        return current.state === expected ? current.state : null;
      },
      60_000,
    );
  }
}

async function poolPercentages(market) {
  const [inFavor, against] = await Promise.all([market.contract.totalInFavor(), market.contract.totalAgainst()]);
  const total = inFavor + against;
  if (total === 0n) return { yes: 0, no: 0 };
  const yes = Number((inFavor * 10_000n) / total) / 100;
  return { yes, no: 100 - yes };
}

async function printTable(markets) {
  console.log('');
  console.log('  ID   STATE      YES %   NO %    DEADLINE            TITLE');
  console.log('  ───  ─────────  ──────  ─────  ──────────────────  ─────────────────────────────────────────');
  for (const market of markets.sort((a, b) => a.marketId - b.marketId)) {
    const pool = await poolPercentages(market);
    console.log(
      `  ${String(market.marketId).padStart(3)}  ${market.state.padEnd(9)}  ` +
        `${pool.yes.toFixed(1).padStart(6)}  ${pool.no.toFixed(1).padStart(5)}  ` +
        `${formatDate(market.deadline)}  ${truncate(market.title, 45)}`,
    );
  }

  const counts = markets.reduce((acc, m) => ({ ...acc, [m.state]: (acc[m.state] ?? 0) + 1 }), {});
  console.log('');
  console.log(
    `  Total: ${counts.OPEN ?? 0} open, ${counts.PENDING ?? 0} closed, ` +
      `${counts.RESOLVED ?? 0} resolved, ${counts.CANCELLED ?? 0} cancelled`,
  );
}

async function alreadySeeded() {
  const { rows } = await repo.pool.query(
    `SELECT count(*)::int AS n FROM drafts WHERE description LIKE $1`,
    [`%${SEED_TAG}%`],
  );
  return rows[0].n;
}

async function main() {
  const chainId = await assertHardhat(
    provider,
    (id) => `This seed uses Hardhat keys: chainId 31337 required (found ${id})`,
  );

  const existing = await alreadySeeded();
  if (existing > 0 && !config.force) {
    console.log(`[seed] found ${existing} demo markets already created.`);
    console.log(`[seed] no changes. Use --force to add another batch of ${MARKETS_PER_BATCH} markets.`);
    return;
  }

  const deployment = loadDeployment();
  const admin = new Wallet(process.env.ADMIN_PRIVATE_KEY || hardhatAccount(0).privateKey, provider);
  const representative = hardhatAccount(4).connect(provider);
  const factory = new Contract(deployment.marketFactory, MARKET_FACTORY_ABI, representative);

  const representativeUser = await repo.findUserByEmail(REPRESENTATIVE_EMAIL);
  if (!representativeUser) {
    throw new Error(`User ${REPRESENTATIVE_EMAIL} not found: run the account seed first`);
  }

  const oracles = (await factory.getOracleRegistry()).map((address) => getAddress(address));
  await ensureRepresentativeWhitelisted(factory, representative.address, admin);

  const students = [5, 6, 7, 8, 9].map((i) => hardhatAccount(i));
  await mine();
  const now = await chainNow();

  const batch = Math.floor(existing / MARKETS_PER_BATCH) + 1;
  const markets = buildMarkets(now, batch);
  console.log(
    `[seed] creating ${markets.length} markets: 8 open, 3 closed, 1 cancelled ` +
      `(chainId ${chainId}, factory ${deployment.marketFactory})`,
  );

  // 1. Off-chain draft: ingestion links it to the event through the metadata hash.
  for (const market of markets) {
    await repo.createDraft({
      creatorId: representativeUser.id,
      title: market.title,
      description: market.description,
      targetThreshold: market.threshold,
      category: market.category,
      metadataHash: market.metadataHash,
      strategyAddress: deployment.parimutuelStrategy,
      deadline: new Date(market.deadline * 1000),
      trialStart: new Date(market.trialStart * 1000),
      trialEnd: new Date(market.trialEnd * 1000),
      resolutionDeadline: new Date(market.resolutionDeadline * 1000),
    });
  }
  console.log(`[seed] ${markets.length} drafts saved in PostgreSQL`);

  // 2. On-chain deploy with the representative's wallet.
  for (const market of markets) {
    const receipt = await (
      await factory.createMarket(
        market.metadataHash,
        deployment.parimutuelStrategy,
        market.deadline,
        market.trialStart,
        market.trialEnd,
        market.resolutionDeadline,
      )
    ).wait();
    market.address = getAddress(findMarketCreated(receipt, factory));
    market.contract = new Contract(market.address, CAMPUS_MARKET_ABI, representative);
    console.log(`[seed] deploy ${market.kind.padEnd(9)} ${shortAddress(market.address)}  ${truncate(market.title, 52)}`);
  }
  await mine(2);

  // 3. Non-empty initial pools (one stake per side + one balancing stake).
  await seedStakes(markets, students, representative.address, oracles);

  // 4. Close the 3 "closed" markets and the one that will be cancelled.
  await closeShortMarkets(markets);

  // 5. Cancel the market after the resolution deadline.
  const cancelled = markets.find((m) => m.kind === 'cancelled');
  await cancelTimedOutMarket(cancelled);

  // 6. Wait for projection into the database.
  await waitForState(markets);

  await printTable(markets);
}

try {
  await main();
} catch (err) {
  console.error(`[seed] error: ${err.shortMessage ?? err.message}`);
  process.exitCode = 1;
} finally {
  provider.destroy();
  await repo.closePool();
}
