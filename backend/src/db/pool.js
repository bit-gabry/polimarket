import pg from 'pg';

const { Pool, types } = pg;

// BIGINT columns hold ids, block numbers and counts, all below 2^53:
// return them as JS numbers instead of strings.
types.setTypeParser(types.builtins.INT8, (value) => Number(value));
// NUMERIC columns (Wei amounts) stay strings: convert them with BigInt(value).

/** Shared connection pool, configured from DATABASE_URL. */
export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.PG_POOL_MAX ?? 10),
});

/**
 * Anything that can run a query: the pool or a client inside a transaction.
 * Every repository function takes it as last argument (default: the pool),
 * so several calls can be composed in one transaction.
 * @typedef {{ query: (text: string, values?: unknown[]) => Promise<import('pg').QueryResult> }} Queryable
 */

/**
 * Runs `fn(client)` inside a transaction: COMMIT if it resolves,
 * ROLLBACK (and rethrow) if it throws.
 * @template T
 * @param {(client: import('pg').PoolClient) => Promise<T>} fn
 * @returns {Promise<T>}
 */
export async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Closes all pooled connections (graceful shutdown, tests). */
export async function closePool() {
  await pool.end();
}
