import { pool } from '../db/pool.js';

/**
 * Last finalized block processed by an ingestion stream.
 * @param {string} stream e.g. 'campus-markets'
 * @returns {Promise<number | null>} null if the stream never ran
 */
export async function getCheckpoint(stream, db = pool) {
  const { rows } = await db.query('SELECT last_processed_block FROM sync_state WHERE stream = $1', [stream]);
  return rows[0]?.last_processed_block ?? null;
}

/**
 * Stores the checkpoint; it never moves backwards. Call it in the same
 * transaction as the event inserts of the block range (see ingestBlockRange).
 * @returns {Promise<number>} the stored checkpoint
 */
export async function saveCheckpoint(stream, blockNumber, db = pool) {
  const { rows } = await db.query(
    `INSERT INTO sync_state (stream, last_processed_block) VALUES ($1, $2)
     ON CONFLICT (stream) DO UPDATE
       SET last_processed_block = GREATEST(sync_state.last_processed_block, EXCLUDED.last_processed_block)
     RETURNING last_processed_block`,
    [stream, blockNumber],
  );
  return rows[0].last_processed_block;
}
