import { pool } from '../db/pool.js';
import { toAddress, toBytes32, toDate, toOutcome } from '../db/convert.js';

/**
 * @typedef {'OPEN' | 'PENDING' | 'RESOLVED' | 'CANCELLED'} MarketState
 * @typedef {object} Market
 * @property {number} id
 * @property {number} draftId
 * @property {number} creatorId
 * @property {string} title
 * @property {string} description
 * @property {number} targetThreshold
 * @property {string} category
 * @property {string} metadataHash
 * @property {string} contractAddress
 * @property {string} creatorAddress
 * @property {string} strategyAddress
 * @property {Date} deadline
 * @property {Date} trialStart
 * @property {Date} trialEnd
 * @property {Date} resolutionDeadline
 * @property {MarketState} state
 * @property {'IN_FAVOR' | 'AGAINST' | null} winningOutcome
 * @property {string | null} cancelReason
 * @property {string[]} oracles            committee addresses, by position
 * @property {number} attestationCount
 * @property {number} cancelVoteCount
 * @property {string} totalInFavor          Wei, decimal string
 * @property {string} totalAgainst          Wei, decimal string
 * @property {string} totalPool             Wei, decimal string
 * @property {number} participants
 * @property {string} deployTxHash
 * @property {number} deployBlockNumber
 * @property {Date} createdAt
 * @property {Date} updatedAt
 */

const SELECT = `
  SELECT m.*, d.creator_id, d.title, d.description, d.target_threshold, d.category,
         t.total_in_favor, t.total_against, t.total_pool, t.participants,
         COALESCE((SELECT array_agg(o.oracle_address::text ORDER BY o.position)
                   FROM market_oracles o WHERE o.market_id = m.id), '{}') AS oracles,
         (SELECT count(*) FROM oracle_logs l WHERE l.market_id = m.id) AS attestation_count,
         (SELECT count(*) FROM cancel_votes v WHERE v.market_id = m.id) AS cancel_vote_count
  FROM markets m
  JOIN drafts d ON d.id = m.draft_id
  JOIN market_pool_totals t ON t.market_id = m.id`;

/** @returns {Market | null} */
function mapMarket(row) {
  if (!row) return null;
  return {
    id: row.id,
    draftId: row.draft_id,
    creatorId: row.creator_id,
    title: row.title,
    description: row.description,
    targetThreshold: row.target_threshold,
    category: row.category,
    metadataHash: row.metadata_hash,
    contractAddress: row.contract_address,
    creatorAddress: row.creator_address,
    strategyAddress: row.strategy_address,
    deadline: row.deadline,
    trialStart: row.trial_start,
    trialEnd: row.trial_end,
    resolutionDeadline: row.resolution_deadline,
    state: row.current_state,
    winningOutcome: row.winning_outcome,
    cancelReason: row.cancel_reason,
    oracles: row.oracles,
    attestationCount: row.attestation_count,
    cancelVoteCount: row.cancel_vote_count,
    totalInFavor: row.total_in_favor,
    totalAgainst: row.total_against,
    totalPool: row.total_pool,
    participants: row.participants,
    deployTxHash: row.deploy_tx_hash,
    deployBlockNumber: row.deploy_block_number,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Projects MarketFactory.MarketCreated: links the draft with the same metadata
 * hash to the new contract and stores the 3-member oracle committee.
 * Idempotent: replaying the same event does not create duplicates.
 * @param {{ marketAddress: string, creator: string, metadataHash: string, strategy: string,
 *           deadline: bigint|number, trialStart: bigint|number, trialEnd: bigint|number,
 *           resolutionDeadline: bigint|number, oracles: string[], txHash: string, blockNumber: number }} event
 * @returns {Promise<{ status: 'created' | 'duplicate' | 'no-draft', marketId: number | null }>}
 *   'no-draft': no draft has this metadata hash (market created outside the platform, not indexed)
 */
export async function createMarketFromEvent(event, db = pool) {
  const contractAddress = toAddress(event.marketAddress);
  const { rows } = await db.query(
    `INSERT INTO markets (draft_id, metadata_hash, contract_address, creator_address, strategy_address,
                          deadline, trial_start, trial_end, resolution_deadline,
                          deploy_tx_hash, deploy_block_number)
     SELECT d.id, d.metadata_hash, $2, $3, $4, $5, $6, $7, $8, $9, $10
     FROM drafts d WHERE d.metadata_hash = $1
     ON CONFLICT DO NOTHING
     RETURNING id`,
    [
      toBytes32(event.metadataHash),
      contractAddress,
      toAddress(event.creator),
      toAddress(event.strategy),
      toDate(event.deadline),
      toDate(event.trialStart),
      toDate(event.trialEnd),
      toDate(event.resolutionDeadline),
      toBytes32(event.txHash),
      event.blockNumber,
    ],
  );

  if (rows.length === 0) {
    const existing = await db.query('SELECT id FROM markets WHERE contract_address = $1', [contractAddress]);
    if (existing.rows.length > 0) return { status: 'duplicate', marketId: existing.rows[0].id };
    return { status: 'no-draft', marketId: null };
  }

  const marketId = rows[0].id;
  await db.query(
    `INSERT INTO market_oracles (market_id, position, oracle_address)
     SELECT $1, t.ord - 1, t.addr FROM unnest($2::text[]) WITH ORDINALITY AS t(addr, ord)
     ON CONFLICT DO NOTHING`,
    [marketId, event.oracles.map(toAddress)],
  );
  return { status: 'created', marketId };
}

/** Market detail (GET /markets/:id). @returns {Promise<Market | null>} */
export async function findMarketById(id, db = pool) {
  const { rows } = await db.query(`${SELECT} WHERE m.id = $1`, [id]);
  return mapMarket(rows[0]);
}

/** @returns {Promise<Market | null>} */
export async function findMarketByContractAddress(contractAddress, db = pool) {
  const { rows } = await db.query(`${SELECT} WHERE m.contract_address = $1`, [toAddress(contractAddress)]);
  return mapMarket(rows[0]);
}

/** Escapes the LIKE wildcards (% and _) and the escape character itself. */
const escapeLike = (text) => text.replace(/[\\%_]/g, '\\$&');

/**
 * Market catalogue (GET /markets), newest deadline first.
 * `search` matches the title as plain text, case-insensitively.
 * @param {{ states?: MarketState[], search?: string, category?: string, limit?: number, offset?: number }} [filters]
 * @returns {Promise<Market[]>}
 */
export async function listMarkets({ states, search, category, limit = 20, offset = 0 } = {}, db = pool) {
  const where = [];
  const values = [];
  if (states?.length) {
    values.push(states);
    where.push(`m.current_state = ANY($${values.length}::market_state[])`);
  }
  if (search) {
    values.push(`%${escapeLike(search)}%`);
    where.push(`d.title ILIKE $${values.length}`);
  }
  if (category) {
    values.push(category);
    where.push(`d.category = $${values.length}`);
  }
  values.push(limit, offset);
  const { rows } = await db.query(
    `${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY m.deadline DESC, m.id DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );
  return rows.map(mapMarket);
}

/**
 * Markets whose committee includes the oracle (/oracle portal).
 * @returns {Promise<(Market & { hasAttested: boolean, hasVotedCancel: boolean })[]>}
 */
export async function listMarketsForOracle(oracleAddress, { states } = {}, db = pool) {
  const values = [toAddress(oracleAddress)];
  let stateFilter = '';
  if (states?.length) {
    values.push(states);
    stateFilter = `AND m.current_state = ANY($2::market_state[])`;
  }
  const { rows } = await db.query(
    `${SELECT}
     WHERE EXISTS (SELECT 1 FROM market_oracles o WHERE o.market_id = m.id AND o.oracle_address = $1)
     ${stateFilter}
     ORDER BY m.trial_end ASC, m.id ASC`,
    values,
  );
  const attested = await db.query('SELECT market_id FROM oracle_logs WHERE oracle_address = $1', [values[0]]);
  const attestedIds = new Set(attested.rows.map((r) => r.market_id));
  const votedCancel = await db.query('SELECT market_id FROM cancel_votes WHERE oracle_address = $1', [values[0]]);
  const votedCancelIds = new Set(votedCancel.rows.map((r) => r.market_id));
  return rows.map((row) => ({
    ...mapMarket(row),
    hasAttested: attestedIds.has(row.id),
    hasVotedCancel: votedCancelIds.has(row.id),
  }));
}

/**
 * OPEN and PENDING markets with their deadlines: used by the Keeper at startup
 * to re-enqueue the close / timeout jobs.
 * @returns {Promise<{ id: number, contractAddress: string, state: MarketState, deadline: Date, resolutionDeadline: Date }[]>}
 */
export async function listActiveMarkets(db = pool) {
  const { rows } = await db.query(
    `SELECT id, contract_address, current_state, deadline, resolution_deadline
     FROM markets WHERE current_state IN ('OPEN', 'PENDING') ORDER BY id`,
  );
  return rows.map((r) => ({
    id: r.id,
    contractAddress: r.contract_address,
    state: r.current_state,
    deadline: r.deadline,
    resolutionDeadline: r.resolution_deadline,
  }));
}

// State transitions follow the contract and only move forward, so replaying an
// old event never moves a market back. Each returns the market id if the row
// changed, null otherwise (unknown market or transition already applied).

/** MarketClosed: OPEN -> PENDING. */
export async function closeMarket(contractAddress, db = pool) {
  const { rows } = await db.query(
    `UPDATE markets SET current_state = 'PENDING'
     WHERE contract_address = $1 AND current_state = 'OPEN' RETURNING id`,
    [toAddress(contractAddress)],
  );
  return rows[0]?.id ?? null;
}

/** MarketResolved(winningOutcome): PENDING -> RESOLVED. */
export async function resolveMarket(contractAddress, winningOutcome, db = pool) {
  const { rows } = await db.query(
    `UPDATE markets SET current_state = 'RESOLVED', winning_outcome = $2
     WHERE contract_address = $1 AND current_state = 'PENDING' RETURNING id`,
    [toAddress(contractAddress), toOutcome(winningOutcome)],
  );
  return rows[0]?.id ?? null;
}

/** MarketCancelled(reason): PENDING -> CANCELLED. */
export async function cancelMarket(contractAddress, reason, db = pool) {
  const { rows } = await db.query(
    `UPDATE markets SET current_state = 'CANCELLED', cancel_reason = $2
     WHERE contract_address = $1 AND current_state = 'PENDING' RETURNING id`,
    [toAddress(contractAddress), reason],
  );
  return rows[0]?.id ?? null;
}

/**
 * Pool totals of every deployed market (to rebuild the Redis odds cache).
 * @returns {Promise<{ marketId: number, totalInFavor: string, totalAgainst: string, totalPool: string, participants: number }[]>}
 */
export async function listPoolTotals(db = pool) {
  const { rows } = await db.query(
    `SELECT market_id, total_in_favor, total_against, total_pool, participants
     FROM market_pool_totals ORDER BY market_id`,
  );
  return rows.map((r) => ({
    marketId: r.market_id,
    totalInFavor: r.total_in_favor,
    totalAgainst: r.total_against,
    totalPool: r.total_pool,
    participants: r.participants,
  }));
}
