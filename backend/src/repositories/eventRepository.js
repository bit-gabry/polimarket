import { pool } from '../db/pool.js';
import { toAddress, toBytes32, toDate, toOutcome, toWei } from '../db/convert.js';

/**
 * Common fields of an ingested log.
 * @typedef {object} LogRef
 * @property {string} contractAddress   address of the emitting CampusMarket
 * @property {string} txHash
 * @property {number} logIndex
 * @property {number} blockNumber
 * @property {bigint|number|Date} blockTime   block.timestamp (Unix seconds) or Date
 */

// All inserts are idempotent (ON CONFLICT DO NOTHING on (tx_hash, log_index)
// and on the per-user / per-oracle unique keys) and resolve the market from the
// contract address. They return the market id when a row was inserted, null
// when the log was already stored or belongs to a market that is not indexed.

function logValues(log) {
  return [toBytes32(log.txHash), log.logIndex, log.blockNumber, toDate(log.blockTime)];
}

/**
 * StakePlaced(user, position, amount)
 * @param {LogRef & { user: string, position: 0|1|'IN_FAVOR'|'AGAINST', amount: bigint|string }} log
 * @returns {Promise<number | null>}
 */
export async function insertStake(log, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO stakes (market_id, user_address, outcome, amount_staked, tx_hash, log_index, block_number, block_time)
     SELECT m.id, $2, $3, $4, $5, $6, $7, $8 FROM markets m WHERE m.contract_address = $1
     ON CONFLICT DO NOTHING
     RETURNING market_id`,
    [toAddress(log.contractAddress), toAddress(log.user), toOutcome(log.position), toWei(log.amount), ...logValues(log)],
  );
  return rows[0]?.market_id ?? null;
}

/**
 * AttestSubmitted(oracle, isAboveThreshold)
 * @param {LogRef & { oracle: string, isAboveThreshold: boolean }} log
 * @returns {Promise<number | null>}
 */
export async function insertAttestation(log, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO oracle_logs (market_id, oracle_address, is_above_threshold, tx_hash, log_index, block_number, block_time)
     SELECT m.id, $2, $3, $4, $5, $6, $7 FROM markets m WHERE m.contract_address = $1
     ON CONFLICT DO NOTHING
     RETURNING market_id`,
    [toAddress(log.contractAddress), toAddress(log.oracle), Boolean(log.isAboveThreshold), ...logValues(log)],
  );
  return rows[0]?.market_id ?? null;
}

/**
 * CancelVoteSubmitted(oracle, voteCount)
 * @param {LogRef & { oracle: string, voteCount: number|bigint }} log
 * @returns {Promise<number | null>}
 */
export async function insertCancelVote(log, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO cancel_votes (market_id, oracle_address, tx_hash, log_index, block_number, block_time)
     SELECT m.id, $2, $3, $4, $5, $6 FROM markets m WHERE m.contract_address = $1
     ON CONFLICT DO NOTHING
     RETURNING market_id`,
    [toAddress(log.contractAddress), toAddress(log.oracle), ...logValues(log)],
  );
  return rows[0]?.market_id ?? null;
}

/**
 * PayoutClaimed(user, amount)
 * @param {LogRef & { user: string, amount: bigint|string }} log
 * @returns {Promise<number | null>}
 */
export async function insertClaim(log, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO claims (market_id, user_address, amount_claimed, tx_hash, log_index, block_number, block_time)
     SELECT m.id, $2, $3, $4, $5, $6, $7 FROM markets m WHERE m.contract_address = $1
     ON CONFLICT DO NOTHING
     RETURNING market_id`,
    [toAddress(log.contractAddress), toAddress(log.user), toWei(log.amount), ...logValues(log)],
  );
  return rows[0]?.market_id ?? null;
}

/** Stakes of a market, in chain order. */
export async function listStakesByMarket(marketId, db = pool) {
  const { rows } = await db.query(
    `SELECT user_address, outcome, amount_staked, tx_hash, block_number, block_time
     FROM stakes WHERE market_id = $1 ORDER BY block_number, log_index`,
    [marketId],
  );
  return rows.map((r) => ({
    userAddress: r.user_address,
    outcome: r.outcome,
    amount: r.amount_staked,
    txHash: r.tx_hash,
    blockNumber: r.block_number,
    blockTime: r.block_time,
  }));
}

/**
 * Latest stakes on the whole platform, newest first (live ticker).
 * @param {number} [limit]
 */
export async function listRecentStakes(limit = 20, db = pool) {
  const { rows } = await db.query(
    `SELECT s.market_id, d.title, s.user_address, s.outcome, s.amount_staked, s.tx_hash, s.block_number, s.block_time
     FROM stakes s
     JOIN markets m ON m.id = s.market_id
     JOIN drafts d ON d.id = m.draft_id
     ORDER BY s.block_number DESC, s.log_index DESC
     LIMIT $1`,
    [limit],
  );
  return rows.map((r) => ({
    marketId: r.market_id,
    marketTitle: r.title,
    userAddress: r.user_address,
    outcome: r.outcome,
    amount: r.amount_staked,
    txHash: r.tx_hash,
    blockNumber: r.block_number,
    blockTime: r.block_time,
  }));
}

/**
 * Stakes and claims of a wallet in one list, newest first (profile "Movimenti").
 * Built from the stakes and claims already projected by the ingestion.
 * @returns {Promise<{ type: 'STAKE' | 'CLAIM', marketId: number, marketTitle: string, marketState: string,
 *   outcome: 'IN_FAVOR' | 'AGAINST' | null, amount: string, txHash: string, blockNumber: number, blockTime: Date }[]>}
 */
export async function listMovements(walletAddress, db = pool) {
  const { rows } = await db.query(
    `SELECT 'STAKE' AS type, s.market_id, d.title, m.current_state, s.outcome,
            s.amount_staked AS amount, s.tx_hash, s.block_number, s.log_index, s.block_time
     FROM stakes s
     JOIN markets m ON m.id = s.market_id
     JOIN drafts d ON d.id = m.draft_id
     WHERE s.user_address = $1
     UNION ALL
     SELECT 'CLAIM', c.market_id, d.title, m.current_state, NULL,
            c.amount_claimed, c.tx_hash, c.block_number, c.log_index, c.block_time
     FROM claims c
     JOIN markets m ON m.id = c.market_id
     JOIN drafts d ON d.id = m.draft_id
     WHERE c.user_address = $1
     ORDER BY block_number DESC, log_index DESC`,
    [toAddress(walletAddress)],
  );
  return rows.map((r) => ({
    type: r.type,
    marketId: r.market_id,
    marketTitle: r.title,
    marketState: r.current_state,
    outcome: r.outcome,
    amount: r.amount,
    txHash: r.tx_hash,
    blockNumber: r.block_number,
    blockTime: r.block_time,
  }));
}

/** Attestations of a market (quorum progress in /markets/:id and /oracle). */
export async function listAttestations(marketId, db = pool) {
  const { rows } = await db.query(
    `SELECT oracle_address, is_above_threshold, tx_hash, block_number, block_time
     FROM oracle_logs WHERE market_id = $1 ORDER BY block_number, log_index`,
    [marketId],
  );
  return rows.map((r) => ({
    oracleAddress: r.oracle_address,
    isAboveThreshold: r.is_above_threshold,
    txHash: r.tx_hash,
    blockNumber: r.block_number,
    blockTime: r.block_time,
  }));
}

/**
 * Positions of a wallet for /profile: one row per market with the user's stakes,
 * the pool totals (input of the Strategy mirror to compute the entitlement) and
 * the claim, if any.
 */
export async function getPortfolio(walletAddress, db = pool) {
  const { rows } = await db.query(
    `SELECT m.id AS market_id, m.contract_address, d.title, m.current_state, m.winning_outcome,
            m.deadline, m.resolution_deadline,
            COALESCE(SUM(s.amount_staked) FILTER (WHERE s.outcome = 'IN_FAVOR'), 0) AS staked_in_favor,
            COALESCE(SUM(s.amount_staked) FILTER (WHERE s.outcome = 'AGAINST'), 0)  AS staked_against,
            t.total_in_favor, t.total_against, t.total_pool,
            c.amount_claimed, c.tx_hash AS claim_tx_hash, c.block_time AS claimed_at
     FROM stakes s
     JOIN markets m ON m.id = s.market_id
     JOIN drafts d ON d.id = m.draft_id
     JOIN market_pool_totals t ON t.market_id = m.id
     LEFT JOIN claims c ON c.market_id = m.id AND c.user_address = s.user_address
     WHERE s.user_address = $1
     GROUP BY m.id, d.title, t.total_in_favor, t.total_against, t.total_pool,
              c.amount_claimed, c.tx_hash, c.block_time
     ORDER BY m.deadline DESC, m.id DESC`,
    [toAddress(walletAddress)],
  );
  return rows.map((r) => ({
    marketId: r.market_id,
    contractAddress: r.contract_address,
    title: r.title,
    state: r.current_state,
    winningOutcome: r.winning_outcome,
    deadline: r.deadline,
    resolutionDeadline: r.resolution_deadline,
    stakedInFavor: r.staked_in_favor,
    stakedAgainst: r.staked_against,
    totalInFavor: r.total_in_favor,
    totalAgainst: r.total_against,
    totalPool: r.total_pool,
    claim: r.amount_claimed === null ? null : { amount: r.amount_claimed, txHash: r.claim_tx_hash, claimedAt: r.claimed_at },
  }));
}
