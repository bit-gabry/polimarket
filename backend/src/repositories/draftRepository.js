import { pool } from '../db/pool.js';
import { toAddress, toBytes32, toDate } from '../db/convert.js';

/**
 * @typedef {object} Draft
 * @property {number} id
 * @property {number} creatorId
 * @property {string} title
 * @property {string} description
 * @property {number} targetThreshold   integer-scaled, e.g. basis points
 * @property {string} category          studio | mensa | trasporti | residenze | biblioteca | eventi
 * @property {string} metadataHash      Keccak-256 of the proposal text
 * @property {string} strategyAddress
 * @property {Date} deadline
 * @property {Date} trialStart
 * @property {Date} trialEnd
 * @property {Date} resolutionDeadline
 * @property {number | null} marketId   set once the draft is deployed on-chain
 * @property {Date} createdAt
 * @property {Date} updatedAt
 */

const SELECT = `
  SELECT d.id, d.creator_id, d.title, d.description, d.target_threshold, d.category, d.metadata_hash,
         d.strategy_address, d.deadline, d.trial_start, d.trial_end, d.resolution_deadline,
         d.created_at, d.updated_at, m.id AS market_id
  FROM drafts d
  LEFT JOIN markets m ON m.draft_id = d.id`;

/** @returns {Draft | null} */
function mapDraft(row) {
  if (!row) return null;
  return {
    id: row.id,
    creatorId: row.creator_id,
    title: row.title,
    description: row.description,
    targetThreshold: row.target_threshold,
    category: row.category,
    metadataHash: row.metadata_hash,
    strategyAddress: row.strategy_address,
    deadline: row.deadline,
    trialStart: row.trial_start,
    trialEnd: row.trial_end,
    resolutionDeadline: row.resolution_deadline,
    marketId: row.market_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// Editable fields: camelCase input name -> [column, converter]
const FIELDS = {
  title: ['title', (v) => v],
  description: ['description', (v) => v],
  targetThreshold: ['target_threshold', (v) => v],
  category: ['category', (v) => v],
  metadataHash: ['metadata_hash', toBytes32],
  strategyAddress: ['strategy_address', toAddress],
  deadline: ['deadline', toDate],
  trialStart: ['trial_start', toDate],
  trialEnd: ['trial_end', toDate],
  resolutionDeadline: ['resolution_deadline', toDate],
};

/**
 * Saves a proposal draft (POST /markets).
 * Throws 23505 if metadataHash already exists, 23514 if the timeline or category is invalid.
 * Omitted optional fields (category) take the column default.
 * @param {Omit<Draft, 'id' | 'marketId' | 'createdAt' | 'updatedAt' | 'category'> & { category?: string }} input
 * @returns {Promise<Draft>}
 */
export async function createDraft(input, db = pool) {
  const columns = ['creator_id'];
  const values = [input.creatorId];
  for (const [name, [column, convert]] of Object.entries(FIELDS)) {
    if (name === 'category' && input.category === undefined) continue;
    columns.push(column);
    values.push(convert(input[name]));
  }
  const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');
  const { rows } = await db.query(
    `INSERT INTO drafts (${columns.join(', ')}) VALUES (${placeholders}) RETURNING id`,
    values,
  );
  return findDraftById(rows[0].id, db);
}

/** @returns {Promise<Draft | null>} */
export async function findDraftById(id, db = pool) {
  const { rows } = await db.query(`${SELECT} WHERE d.id = $1`, [id]);
  return mapDraft(rows[0]);
}

/** @returns {Promise<Draft | null>} */
export async function findDraftByMetadataHash(metadataHash, db = pool) {
  const { rows } = await db.query(`${SELECT} WHERE d.metadata_hash = $1`, [toBytes32(metadataHash)]);
  return mapDraft(rows[0]);
}

/** Drafts of a representative, newest first. @returns {Promise<Draft[]>} */
export async function listDraftsByCreator(creatorId, db = pool) {
  const { rows } = await db.query(`${SELECT} WHERE d.creator_id = $1 ORDER BY d.created_at DESC, d.id DESC`, [
    creatorId,
  ]);
  return rows.map(mapDraft);
}

/**
 * Updates the given fields of a draft that has not been deployed yet.
 * @param {number} id
 * @param {Partial<Draft>} changes
 * @returns {Promise<Draft | null>} null if missing or already deployed
 */
export async function updateDraft(id, changes, db = pool) {
  const sets = [];
  const values = [id];
  for (const [name, [column, convert]] of Object.entries(FIELDS)) {
    if (changes[name] === undefined) continue;
    values.push(convert(changes[name]));
    sets.push(`${column} = $${values.length}`);
  }
  if (sets.length === 0) return findDraftById(id, db);
  const { rowCount } = await db.query(
    `UPDATE drafts SET ${sets.join(', ')}
     WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM markets WHERE draft_id = $1)`,
    values,
  );
  return rowCount === 1 ? findDraftById(id, db) : null;
}

/**
 * Deletes a draft that has not been deployed yet.
 * @returns {Promise<boolean>} true if deleted
 */
export async function deleteDraft(id, db = pool) {
  const { rowCount } = await db.query(
    `DELETE FROM drafts WHERE id = $1 AND NOT EXISTS (SELECT 1 FROM markets WHERE draft_id = $1)`,
    [id],
  );
  return rowCount === 1;
}
