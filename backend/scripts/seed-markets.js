// Seed di mercati demo per la piattaforma locale (NON in tempo reale).
//
// Crea 12 mercati in un colpo solo:
//   - 8 OPEN      (puntate aperte, deadline futura)
//   - 3 PENDING   (puntate chiuse, in attesa dell'esito)
//   - 1 CANCELLED (annullato per timeout)
//
// Le proposte vengono salvate in PostgreSQL e i mercati vengono deployati
// davvero su Hardhat tramite MarketFactory.createMarket(). L'ingestion engine
// proietta poi eventi, stati e puntate nel database e in Redis.
//
// Uso (stack Docker attivo):
//   docker compose cp backend/scripts/seed-markets.js backend:/app/scripts/seed-markets.js
//   docker compose exec backend node scripts/seed-markets.js
//
// Opzioni:
//   --force    ignora il controllo sui mercati demo già creati e aggiunge un
//              nuovo blocco di 12 mercati
//
// Variabili opzionali:
//   RPC_URL=http://blockchain:8545
//   DEPLOYMENT_FILE=/deployments/localhost.json
//   MARKET_REFRESH_MS=1000       polling di ingestion/DB
//   SHORT_DEADLINE_SECONDS=25    attesa prima di chiudere i mercati demo chiusi
//   CANCEL_DELAY_SECONDS=10      attesa, dopo la fine della sperimentazione, prima di annullare
//
// Funziona solo su Hardhat (chainId 31337): usa gli account di test #0-#9.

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
// La sperimentazione termina un minuto dopo la chiusura del mercato.
const TRIAL_DURATION_SECONDS = 60;

const config = {
  rpcUrl: process.env.RPC_URL ?? DEFAULT_RPC_URL,
  refreshMs: Math.max(200, Number(process.env.MARKET_REFRESH_MS ?? 1000)),
  shortDeadlineSeconds: Math.max(10, Number(process.env.SHORT_DEADLINE_SECONDS ?? 25)),
  cancelDelaySeconds: Math.max(5, Number(process.env.CANCEL_DELAY_SECONDS ?? 10)),
  force: process.argv.slice(2).includes('--force'),
};

/** Deployment JSON: DEPLOYMENT_FILE, poi blockchain/, poi shared/. */
function loadDeployment() {
  const deployment = findDeployment({ fallbacks: LOCAL_DEPLOYMENT_FILES });
  if (!deployment) throw new Error('Deployment non trovato: imposta DEPLOYMENT_FILE');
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
  poll(label, fn, { timeoutMs, intervalMs: config.refreshMs, timeoutMessage: (l) => `Timeout in attesa di: ${l}` });

// pollingInterval basso: su Hardhat i blocchi sono immediati e tx.wait() non deve
// aspettare i 4 secondi di default tra due interrogazioni.
const provider = new JsonRpcProvider(config.rpcUrl, undefined, { cacheTimeout: -1, pollingInterval: 100 });

// 8 mercati attivi. Le deadline sono volutamente lontane.
const OPEN_MARKETS = [
  {
    title: 'Aumentare le postazioni studio nella biblioteca centrale',
    category: 'biblioteca',
    threshold: 7000,
  },
  {
    title: "Estendere l'orario della mensa fino alle 21:00",
    category: 'mensa',
    threshold: 6500,
  },
  {
    title: 'Navetta gratuita tra Campus Orabona e stazione centrale',
    category: 'trasporti',
    threshold: 6000,
  },
  {
    title: 'Installare colonnine di ricarica per e-bike in ogni dipartimento',
    category: 'trasporti',
    threshold: 5500,
  },
  {
    title: 'Aprire una sala studio notturna nel plesso DEI',
    category: 'studio',
    threshold: 7000,
  },
  {
    title: 'Ridurre del 20% il prezzo dei pasti nella mensa di Ingegneria',
    category: 'mensa',
    threshold: 7500,
  },
  {
    title: 'Nuovi posti letto convenzionati per gli studenti fuori sede',
    category: 'residenze',
    threshold: 6500,
  },
  {
    title: 'Settimana di eventi sportivi inter-dipartimentali',
    category: 'eventi',
    threshold: 5000,
  },
];

// 3 mercati con puntate chiuse: dopo la deadline passano a PENDING.
const CLOSED_MARKETS = [
  {
    title: 'Wi-Fi ad alta densità nelle aule del DMMM',
    category: 'studio',
    threshold: 6000,
  },
  {
    title: "Distributori d'acqua gratuiti in tutti i corridoi",
    category: 'eventi',
    threshold: 5500,
  },
  {
    title: 'Ampliare gli spazi verdi del campus',
    category: 'residenze',
    threshold: 6500,
  },
];

// 1 mercato che verrà chiuso e poi annullato per timeout.
const CANCELLED_MARKET = {
  title: "Prolungare la validità dell'abbonamento mensa anche in estate",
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
  const suffix = batch > 1 ? ` (blocco ${batch})` : '';
  const description = `${market.title}: mercato demo generato da scripts/seed-markets.js ${SEED_TAG}${suffix}`;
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
      // log di un altro contratto
    }
  }
  throw new Error('Evento MarketCreated non trovato nella ricevuta');
}

async function ensureRepresentativeWhitelisted(factory, representativeAddress, adminSigner) {
  if (await factory.isWhitelistedRepresentative(representativeAddress)) return;
  const adminFactory = factory.connect(adminSigner);
  console.log(`[seed] whitelist del rappresentante ${representativeAddress}…`);
  await (await adminFactory.setRepresentativeStatus(representativeAddress, true)).wait();
}

/** Puntate iniziali: una per lato, poi una terza più grande. */
async function seedStakes(markets, students, representativeAddress, oracles) {
  const forbidden = new Set([
    representativeAddress.toLowerCase(),
    ...oracles.map((a) => a.toLowerCase()),
  ]);
  const stakers = students.filter((w) => !forbidden.has(w.address.toLowerCase()));
  if (stakers.length === 0) throw new Error('Nessun wallet studente disponibile per le puntate demo');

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
  console.log(`[seed] ${betIndex} puntate iniziali inviate (${stakers.length} wallet studente)`);
}

async function closeShortMarkets(markets) {
  const short = markets.filter((m) => m.kind !== 'open');
  if (short.length === 0) return;

  console.log(`[seed] attendo la deadline dei ${short.length} mercati brevi…`);
  await waitForChainTime(short[0].deadline);

  for (const market of short) {
    try {
      await (await market.contract.closeMarket()).wait();
      console.log(`[seed] chiuso #${market.marketId ?? '?'} ${shortAddress(market.address)}`);
    } catch (err) {
      const message = err.shortMessage ?? err.message;
      if (/not open|invalid state/i.test(message)) {
        console.log(`[seed] già chiuso #${market.marketId ?? '?'} ${shortAddress(market.address)}`);
      } else {
        throw err;
      }
    }
  }
  await mine(2);
}

async function cancelTimedOutMarket(market) {
  console.log(`[seed] attendo la resolution deadline del mercato annullato…`);
  await waitForChainTime(market.resolutionDeadline + 1);

  try {
    await (await market.contract.cancelMarketDueToTimeout()).wait();
    console.log(`[seed] annullato #${market.marketId ?? '?'} ${shortAddress(market.address)}`);
  } catch (err) {
    const message = err.shortMessage ?? err.message;
    if (/invalid state|not pending/i.test(message)) {
      console.log(`[seed] già annullato #${market.marketId ?? '?'} ${shortAddress(market.address)}`);
    } else {
      throw err;
    }
  }
  await mine(2);
}

async function waitForState(markets) {
  console.log('[seed] attendo che ingestion proietti mercati e stati nel database…');
  for (const market of markets) {
    const row = await waitFor(
      `market ${shortAddress(market.address)} in PostgreSQL`,
      () => repo.findMarketByContractAddress(market.address),
    );
    market.marketId = row.id;

    const expected = market.kind === 'open' ? 'OPEN' : market.kind === 'closed' ? 'PENDING' : 'CANCELLED';
    market.state = await waitFor(
      `stato ${expected} per #${row.id}`,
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
  console.log('  ID   STATO      SÌ %    NO %   DEADLINE            TITOLO');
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
    `  Totale: ${counts.OPEN ?? 0} aperti, ${counts.PENDING ?? 0} chiusi, ` +
      `${counts.RESOLVED ?? 0} risolti, ${counts.CANCELLED ?? 0} annullati`,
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
    (id) => `Questo seed usa le chiavi Hardhat: serve chainId 31337 (trovato ${id})`,
  );

  const existing = await alreadySeeded();
  if (existing > 0 && !config.force) {
    console.log(`[seed] trovati ${existing} mercati demo già creati.`);
    console.log(`[seed] nessuna modifica. Usa --force per aggiungere un altro blocco di ${MARKETS_PER_BATCH} mercati.`);
    return;
  }

  const deployment = loadDeployment();
  const admin = new Wallet(process.env.ADMIN_PRIVATE_KEY || hardhatAccount(0).privateKey, provider);
  const representative = hardhatAccount(4).connect(provider);
  const factory = new Contract(deployment.marketFactory, MARKET_FACTORY_ABI, representative);

  const representativeUser = await repo.findUserByEmail(REPRESENTATIVE_EMAIL);
  if (!representativeUser) {
    throw new Error(`Utente ${REPRESENTATIVE_EMAIL} non trovato: esegui prima il seed degli account`);
  }

  const oracles = (await factory.getOracleRegistry()).map((address) => getAddress(address));
  await ensureRepresentativeWhitelisted(factory, representative.address, admin);

  const students = [5, 6, 7, 8, 9].map((i) => hardhatAccount(i));
  await mine();
  const now = await chainNow();

  const batch = Math.floor(existing / MARKETS_PER_BATCH) + 1;
  const markets = buildMarkets(now, batch);
  console.log(
    `[seed] creo ${markets.length} mercati: 8 aperti, 3 chiusi, 1 annullato ` +
      `(chainId ${chainId}, factory ${deployment.marketFactory})`,
  );

  // 1. Bozza off-chain: l'ingestion la collega all'evento tramite metadata hash.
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
  console.log(`[seed] ${markets.length} bozze salvate in PostgreSQL`);

  // 2. Deploy on-chain con il wallet del rappresentante.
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

  // 3. Pool iniziali non vuoti (una puntata per lato + una di sbilanciamento).
  await seedStakes(markets, students, representative.address, oracles);

  // 4. Chiudi i 3 mercati "chiusi" e quello che verrà annullato.
  await closeShortMarkets(markets);

  // 5. Annulla il mercato dopo la resolution deadline.
  const cancelled = markets.find((m) => m.kind === 'cancelled');
  await cancelTimedOutMarket(cancelled);

  // 6. Attendi la proiezione nel database.
  await waitForState(markets);

  await printTable(markets);
}

try {
  await main();
} catch (err) {
  console.error(`[seed] errore: ${err.shortMessage ?? err.message}`);
  process.exitCode = 1;
} finally {
  provider.destroy();
  await repo.closePool();
}
