// Simulatore di puntate per la piattaforma locale (NON committato).
//
// Genera un flusso continuo di puntate on-chain su mercati OPEN scelti a caso.
// Ogni mercato riceve un profilo di bias, così il pool non resta mai a media
// zero: alcuni mercati tendono al SÌ, altri al NO, alcuni hanno un vincitore
// netto (circa 85/15) ma mai il 100% di un lato.
//
// Uso (stack Docker attivo):
//   docker compose cp backend/scripts/simulate-bets.js backend:/app/scripts/
//   docker compose exec backend node scripts/simulate-bets.js
//
// Variabili opzionali:
//   BET_INTERVAL_MS=700      pausa base tra due puntate
//   BET_MIN_ETH=0.01         importo minimo
//   BET_MAX_ETH=0.40         importo massimo ordinario
//   BET_HIGH_CHANCE=0.12     probabilità di una puntata alta
//   BET_HIGH_MIN_ETH=1       importo minimo delle puntate alte
//   BET_HIGH_MAX_ETH=3       importo massimo delle puntate alte
//   BET_WALLETS=14           quanti account Hardhat usare (#5..#18)
//   MARKET_REFRESH_MS=5000   ogni quanto rileggere i mercati dal database
//   RUN_ONCE=1               fa una sola puntata e termina
//
// Si ferma con Ctrl+C.

import 'dotenv/config';
import { Contract, HDNodeWallet, JsonRpcProvider, formatEther, getAddress, parseEther } from 'ethers';
import { closePool, pool } from '../src/db/pool.js';

const HARDHAT_CHAIN_ID = 31337n;
const HARDHAT_MNEMONIC = 'test test test test test test test test test test test junk';

// Solo le funzioni usate: evita di dipendere dal file ABI condiviso.
const MARKET_ABI = [
  'function stakeInFavor() payable',
  'function stakeAgainst() payable',
  'function totalInFavor() view returns (uint256)',
  'function totalAgainst() view returns (uint256)',
];

const PROFILES = [
  { key: 'YES_NETTO', pYes: 0.85, label: 'SÌ netto' },
  { key: 'YES', pYes: 0.65, label: 'SÌ' },
  { key: 'NO_NETTO', pYes: 0.15, label: 'NO netto' },
  { key: 'NO', pYes: 0.35, label: 'NO' },
];

const minEth = Math.max(0.0001, Number(process.env.BET_MIN_ETH ?? 0.01));
const maxEth = Math.max(minEth + 0.0001, Number(process.env.BET_MAX_ETH ?? 0.4));
const highMinEth = Math.max(maxEth, Number(process.env.BET_HIGH_MIN_ETH ?? 1));
const highMaxEth = Math.max(highMinEth, Number(process.env.BET_HIGH_MAX_ETH ?? 3));

const config = {
  rpcUrl: process.env.RPC_URL ?? 'http://localhost:8545',
  intervalMs: Math.max(100, Number(process.env.BET_INTERVAL_MS ?? 700)),
  refreshMs: Math.max(1000, Number(process.env.MARKET_REFRESH_MS ?? 5000)),
  minEth,
  maxEth,
  highChance: Math.min(1, Math.max(0, Number(process.env.BET_HIGH_CHANCE ?? 0.12))),
  highMinEth,
  highMaxEth,
  // #19 è il keeper: usarlo anche qui causerebbe collisioni di nonce.
  walletCount: Math.min(14, Math.max(1, Number(process.env.BET_WALLETS ?? 14))),
  runOnce: process.env.RUN_ONCE === '1',
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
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

function shortAddress(address) {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function truncate(text, length) {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

/**
 * Importo con distribuzione sbilanciata verso le puntate piccole; ogni tanto
 * (BET_HIGH_CHANCE) esce una puntata alta nell'intervallo dedicato.
 */
function randomAmount() {
  const high = Math.random() < config.highChance;
  const min = high ? config.highMinEth : config.minEth;
  const max = high ? config.highMaxEth : config.maxEth;
  const r = Math.random();
  const eth = min + (max - min) * r * r;
  return { amount: parseEther(eth.toFixed(3)), high };
}

/** Legge i mercati realmente aperto e con deadline futura. */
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
 * Assegna i profili a rotazione mescolata: i primi quattro mercati ricevono
 * tutti e quattro i profili, poi si ricomincia. I mercati già visti mantengono
 * il proprio bias.
 */
const profileByMarket = new Map();
const betsByMarket = new Map(); // address -> { yes, no }
let profileDeck = [];

function profileFor(market) {
  if (!profileByMarket.has(market.address)) {
    if (profileDeck.length === 0) profileDeck = shuffle(PROFILES);
    const profile = profileDeck.pop();
    profileByMarket.set(market.address, profile);
    console.log(`[sim] profilo ${profile.label.padEnd(9)} -> #${market.id} "${truncate(market.title, 46)}"`);
  }
  return profileByMarket.get(market.address);
}

/**
 * Sceglie il lato rispettando il bias del mercato. Le prime due puntate di ogni
 * mercato sono una per lato: così nessun mercato resta al 100% SÌ o 100% NO,
 * poi il profilo sbilancia il volume verso il lato previsto.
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

async function makeWallets(provider) {
  return Array.from({ length: config.walletCount }, (_, i) => {
    // #0 admin, #1-#3 oracoli, #4 rappresentante: non possono puntare.
    // #19 è riservato al keeper, quindi il massimo è #18.
    const index = 5 + i;
    return HDNodeWallet.fromPhrase(
      HARDHAT_MNEMONIC,
      undefined,
      `m/44'/60'/0'/0/${index}`,
    ).connect(provider);
  });
}

async function placeBet(markets, wallets) {
  const market = pick(markets);
  const profile = profileFor(market);
  const yes = chooseSide(market, profile);

  // Il creatore non può puntare sul proprio mercato.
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
    `[sim] ${yes ? 'SÌ' : 'NO'} ${Number(formatEther(amount)).toFixed(3)} ETH` +
      `${high ? ' (alta)' : ''}` +
      ` · ${shortAddress(wallet.address)}` +
      ` · ${profile.label.padEnd(9)}` +
      ` · #${market.id} "${truncate(market.title, 40)}"` +
      ` · pool SÌ ${yesPct.toFixed(1)}% / NO ${(100 - yesPct).toFixed(1)}%`,
  );
  return true;
}

async function main() {
  const provider = new JsonRpcProvider(config.rpcUrl, undefined, { cacheTimeout: -1 });
  try {
    const { chainId } = await provider.getNetwork();
    if (chainId !== HARDHAT_CHAIN_ID) {
      throw new Error(`Questo simulatore usa le chiavi Hardhat: serve chainId 31337 (trovato ${chainId}).`);
    }

    const wallets = await makeWallets(provider);
    console.log(
      `[sim] attivo: ${wallets.length} wallet (#5..#${4 + config.walletCount}), ` +
        `intervallo ${config.intervalMs} ms, importi ${config.minEth}-${config.maxEth} ETH, ` +
        `alte ${config.highMinEth}-${config.highMaxEth} ETH (${Math.round(config.highChance * 100)}%)`,
    );
    console.log(`[sim] RPC ${config.rpcUrl}`);

    if (config.runOnce) {
      const markets = await loadMarkets();
      if (markets.length === 0) {
        console.log('[sim] nessun mercato OPEN con deadline futura.');
        return;
      }
      await placeBet(markets, wallets);
      return;
    }

    let running = true;
    const stop = () => {
      if (!running) return;
      running = false;
      console.log('\n[sim] arresto richiesto, chiudo dopo la puntata corrente…');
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
            console.log(`[sim] ${markets.length} mercati attivi (${added.length} nuovi)`);
          } else if (markets.length === 0) {
            console.log('[sim] nessun mercato OPEN con deadline futura: attendo…');
          }
        } catch (err) {
          console.error(`[sim] lettura mercati fallita: ${err.shortMessage ?? err.message}`);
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
        console.error(`[sim] puntata saltata: ${message}`);
        // Deadline superata o mercato chiuso: forza una rilettura al prossimo giro.
        if (/deadline|closed|state|not open/i.test(message)) lastRefresh = 0;
      }

      if (!running) break;
      const jitter = randomInt(Math.max(1, Math.floor(config.intervalMs / 2)));
      await sleep(config.intervalMs + jitter);
    }

    console.log(`[sim] fermato dopo ${bets} puntate.`);
  } finally {
    provider.destroy();
    await closePool();
  }
}

main().catch((error) => {
  console.error(`[sim] errore: ${error.shortMessage ?? error.message}`);
  process.exitCode = 1;
});
