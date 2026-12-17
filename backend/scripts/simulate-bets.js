// Bet simulator for the local platform (NOT committed).
//
// Generates a continuous stream of on-chain bets on randomly chosen OPEN markets.
// Each market receives a bias profile, so the pool never averages out to
// zero: some markets lean toward YES, others toward NO, some have a clear
// winner (about 85/15) but never 100% on one side.
//
// Usage (Docker stack running):
//   docker compose cp backend/scripts/simulate-bets.js backend:/app/scripts/
//   docker compose exec backend node scripts/simulate-bets.js
//
// Optional variables:
//   BET_INTERVAL_MS=700      base pause between two bets
//   BET_MIN_ETH=0.01         minimum amount
//   BET_MAX_ETH=0.40         maximum regular amount
//   BET_HIGH_CHANCE=0.12     probability of a high bet
//   BET_HIGH_MIN_ETH=1       minimum high bet amount
//   BET_HIGH_MAX_ETH=3       maximum high bet amount
//   BET_WALLETS=14           how many Hardhat accounts to use (#5..#18)
//   MARKET_REFRESH_MS=5000   how often to re-read markets from the database
//   RUN_ONCE=1               place a single bet and terminate
//
// Stops with Ctrl+C.

import 'dotenv/config';
import { Contract, JsonRpcProvider, formatEther, getAddress, parseEther } from 'ethers';
import { closePool, pool } from '../src/db/pool.js';
import { DEFAULT_RPC_URL } from '../src/config/constants.js';
import { assertHardhat, hardhatAccount } from './lib/hardhat.js';
import { shortAddress, sleep, truncate } from './lib/helpers.js';

// Only the functions used: avoids depending on the shared ABI file.
const MARKET_ABI = [
  'function stakeInFavor() payable',
  'function stakeAgainst() payable',
  'function totalInFavor() view returns (uint256)',
  'function totalAgainst() view returns (uint256)',
];

const PROFILES = [
  { key: 'YES_NETTO', pYes: 0.85, label: 'YES strong' },
  { key: 'YES', pYes: 0.65, label: 'YES' },
  { key: 'NO_NETTO', pYes: 0.15, label: 'NO strong' },
  { key: 'NO', pYes: 0.35, label: 'NO' },
];

const minEth = Math.max(0.0001, Number(process.env.BET_MIN_ETH ?? 0.01));
const maxEth = Math.max(minEth + 0.0001, Number(process.env.BET_MAX_ETH ?? 0.4));
const highMinEth = Math.max(maxEth, Number(process.env.BET_HIGH_MIN_ETH ?? 1));
const highMaxEth = Math.max(highMinEth, Number(process.env.BET_HIGH_MAX_ETH ?? 3));

const config = {
  rpcUrl: process.env.RPC_URL ?? DEFAULT_RPC_URL,
  intervalMs: Math.max(100, Number(process.env.BET_INTERVAL_MS ?? 700)),
  refreshMs: Math.max(1000, Number(process.env.MARKET_REFRESH_MS ?? 5000)),
  minEth,
  maxEth,
  highChance: Math.min(1, Math.max(0, Number(process.env.BET_HIGH_CHANCE ?? 0.12))),
  highMinEth,
  highMaxEth,
  // #19 is the keeper: using it here too would cause nonce collisions.
  walletCount: Math.min(14, Math.max(1, Number(process.env.BET_WALLETS ?? 14))),
  runOnce: process.env.RUN_ONCE === '1',
};

const randomInt = (max) => Math.floor(Math.random() * max);
const pick = (items) => items[randomInt(items.length)];

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Amount skewed toward small bets; every so often
 * (BET_HIGH_CHANCE) a high bet in the dedicated range is produced.
 */
function randomAmount() {
  const high = Math.random() < config.highChance;
  const min = high ? config.highMinEth : config.minEth;
  const max = high ? config.highMaxEth : config.maxEth;
  const r = Math.random();
  const eth = min + (max - min) * r * r;
  return { amount: parseEther(eth.toFixed(3)), high };
}

/** Reads markets that are actually open and have a future deadline. */
async function loadMarkets() {
  const { rows } = await pool.query(
    `SELECT m.id, m.contract_address, m.creator_address, m.deadline, d.title
       FROM markets m
       JOIN drafts d ON d.id = m.draft_id
      WHERE m.current_state = 'OPEN' AND m.deadline > now()
      ORDER BY m.id`,
  );
  return rows.map((row) => ({
    id: row.id,
    address: getAddress(row.contract_address),
    creator: getAddress(row.creator_address),
    deadline: row.deadline,
    title: row.title,
  }));
}

/**
 * Assigns profiles in shuffled rotation: the first four markets receive
 * all four profiles, then it starts over. Markets already seen keep
 * their own bias.
 */
const profileByMarket = new Map();
const betsByMarket = new Map(); // address -> { yes, no }
let profileDeck = [];

function profileFor(market) {
  if (!profileByMarket.has(market.address)) {
    if (profileDeck.length === 0) profileDeck = shuffle(PROFILES);
    const profile = profileDeck.pop();
    profileByMarket.set(market.address, profile);
    console.log(`[sim] profile ${profile.label.padEnd(9)} -> #${market.id} "${truncate(market.title, 46)}"`);
  }
  return profileByMarket.get(market.address);
}

/**
 * Chooses the side respecting the market bias. The first two bets of each
 * market are one per side, so no market stays at 100% YES or 100% NO;
 * then the profile skews volume toward the expected side.
 */
function chooseSide(market, profile) {
  const stats = betsByMarket.get(market.address) ?? { yes: 0, no: 0 };
  let yes;
  if (stats.yes === 0 && stats.no === 0) {
    yes = profile.pYes >= 0.5;
  } else if (stats.yes === 0) {
    yes = true;
  } else if (stats.no === 0) {
    yes = false;
  } else {
    yes = Math.random() < profile.pYes;
  }
  if (yes) stats.yes += 1;
  else stats.no += 1;
  betsByMarket.set(market.address, stats);
  return yes;
}

function makeWallets(provider) {
  // #0 admin, #1-#3 oracles, #4 representative: they cannot bet.
  // #19 is reserved for the keeper, so the maximum is #18.
  return Array.from({ length: config.walletCount }, (_, i) => hardhatAccount(5 + i).connect(provider));
}

async function placeBet(markets, wallets) {
  const market = pick(markets);
  const profile = profileFor(market);
  const yes = chooseSide(market, profile);

  // The creator cannot bet on their own market.
  const candidates = wallets.filter(
    (wallet) => wallet.address.toLowerCase() !== market.creator.toLowerCase(),
  );
  if (candidates.length === 0) return false;

  const wallet = pick(candidates);
  const { amount, high } = randomAmount();
  const contract = new Contract(market.address, MARKET_ABI, wallet);

  const tx = yes
    ? await contract.stakeInFavor({ value: amount })
    : await contract.stakeAgainst({ value: amount });
  await tx.wait();

  const [inFavor, against] = await Promise.all([
    contract.totalInFavor(),
    contract.totalAgainst(),
  ]);
  const total = inFavor + against;
  const yesPct = total > 0n ? Number((inFavor * 10_000n) / total) / 100 : 0;

  console.log(
    `[sim] ${yes ? 'YES' : 'NO'} ${Number(formatEther(amount)).toFixed(3)} ETH` +
      `${high ? ' (high)' : ''}` +
      ` | ${shortAddress(wallet.address)}` +
      ` | ${profile.label.padEnd(9)}` +
      ` | #${market.id} "${truncate(market.title, 40)}"` +
      ` | pool YES ${yesPct.toFixed(1)}% / NO ${(100 - yesPct).toFixed(1)}%`,
  );
  return true;
}

async function main() {
  const provider = new JsonRpcProvider(config.rpcUrl, undefined, { cacheTimeout: -1 });
  try {
    await assertHardhat(
      provider,
      (chainId) => `This simulator uses Hardhat keys: chainId 31337 required (found ${chainId}).`,
    );

    const wallets = makeWallets(provider);
    console.log(
      `[sim] running: ${wallets.length} wallets (#5..#${4 + config.walletCount}), ` +
        `interval ${config.intervalMs} ms, amounts ${config.minEth}-${config.maxEth} ETH, ` +
        `high ${config.highMinEth}-${config.highMaxEth} ETH (${Math.round(config.highChance * 100)}%)`,
    );
    console.log(`[sim] RPC ${config.rpcUrl}`);

    if (config.runOnce) {
      const markets = await loadMarkets();
      if (markets.length === 0) {
        console.log('[sim] no OPEN markets with a future deadline.');
        return;
      }
      await placeBet(markets, wallets);
      return;
    }

    let running = true;
    const stop = () => {
      if (!running) return;
      running = false;
      console.log('\n[sim] stop requested, shutting down after the current bet…');
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);

    let markets = [];
    let lastRefresh = 0;
    let bets = 0;

    while (running) {
      if (Date.now() - lastRefresh >= config.refreshMs) {
        try {
          const previous = new Set(markets.map((market) => market.address));
          markets = await loadMarkets();
          lastRefresh = Date.now();
          const added = markets.filter((market) => !previous.has(market.address));
          if (added.length > 0) {
            console.log(`[sim] ${markets.length} active markets (${added.length} new)`);
          } else if (markets.length === 0) {
            console.log('[sim] no OPEN markets with a future deadline: waiting…');
          }
        } catch (err) {
          console.error(`[sim] failed to read markets: ${err.shortMessage ?? err.message}`);
        }
      }

      if (markets.length === 0) {
        await sleep(Math.min(config.refreshMs, 2000));
        continue;
      }

      try {
        if (await placeBet(markets, wallets)) bets += 1;
      } catch (err) {
        const message = err.shortMessage ?? err.reason ?? err.message;
        console.error(`[sim] bet skipped: ${message}`);
        // Deadline passed or market closed: force a re-read on the next round.
        if (/deadline|closed|state|not open/i.test(message)) lastRefresh = 0;
      }

      if (!running) break;
      const jitter = randomInt(Math.max(1, Math.floor(config.intervalMs / 2)));
      await sleep(config.intervalMs + jitter);
    }

    console.log(`[sim] stopped after ${bets} bets.`);
  } finally {
    provider.destroy();
    await closePool();
  }
}

main().catch((error) => {
  console.error(`[sim] error: ${error.shortMessage ?? error.message}`);
  process.exitCode = 1;
});
