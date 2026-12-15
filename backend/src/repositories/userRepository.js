import { pool } from '../db/pool.js';
import { toAddress } from '../db/convert.js';

/**
 * @typedef {'STUDENT' | 'REPRESENTATIVE' | 'ORACLE_ADMIN'} UserRole
 * @typedef {object} User
 * @property {number} id
 * @property {string} firstName
 * @property {string} lastName
 * @property {string} studentId   institutional student ID (matricola), unique
 * @property {string} email
 * @property {string} passwordHash
 * @property {UserRole} role
 * @property {'DEI'|'DMMM'|'DIF'|'DICATECH'|'ARCOD'} department
 * @property {string | null} walletAddress
 * @property {Date | null} walletPairedAt
 * @property {Date} createdAt
 * @property {Date} updatedAt
 */

const COLUMNS = `id, first_name, last_name, student_id, email, password_hash, role, department, wallet_address, wallet_paired_at, created_at, updated_at`;

/** @returns {User | null} */
function mapUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    studentId: row.student_id,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    department: row.department,
    walletAddress: row.wallet_address,
    walletPairedAt: row.wallet_paired_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** User without the password hash, safe to send to the client. */
export function toPublicUser(user) {
  if (!user) return null;
  const { passwordHash, ...rest } = user;
  return rest;
}

/**
 * Creates a user. Throws a unique violation (23505) if the e-mail or the
 * student ID already exists.
 * @param {{ firstName: string, lastName: string, studentId: string,
 *           email: string, passwordHash: string, role?: UserRole,
 *           department?: string, walletAddress?: string | null }} input
 * @returns {Promise<User>}
 */
export async function createUser(
  {
    firstName,
    lastName,
    studentId,
    email,
    passwordHash,
    role = 'STUDENT',
    department = 'DEI',
    walletAddress = null,
  },
  db = pool,
) {
  // A wallet set at registration is already proven with SIWE, so it is paired
  // immediately and satisfies users_wallet_paired.
  const wallet = walletAddress ? toAddress(walletAddress) : null;
  const { rows } = await db.query(
    `INSERT INTO users (first_name, last_name, student_id, email, password_hash, role, department, wallet_address, wallet_paired_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING ${COLUMNS}`,
    [firstName, lastName, studentId, email, passwordHash, role, department, wallet, wallet ? new Date() : null],
  );
  return mapUser(rows[0]);
}

/** @returns {Promise<User | null>} */
export async function findUserById(id, db = pool) {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id]);
  return mapUser(rows[0]);
}

/** Case-insensitive lookup, used by POST /auth/login. @returns {Promise<User | null>} */
export async function findUserByEmail(email, db = pool) {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM users WHERE lower(email) = lower($1)`, [email]);
  return mapUser(rows[0]);
}

/** @returns {Promise<User | null>} */
export async function findUserByStudentId(studentId, db = pool) {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM users WHERE student_id = $1`, [studentId]);
  return mapUser(rows[0]);
}

/** @returns {Promise<User | null>} */
export async function findUserByWallet(walletAddress, db = pool) {
  const { rows } = await db.query(`SELECT ${COLUMNS} FROM users WHERE wallet_address = $1`, [
    toAddress(walletAddress),
  ]);
  return mapUser(rows[0]);
}

/**
 * Pairs a wallet after a successful SIWE verification.
 * Throws a unique violation (23505) if the wallet belongs to another user.
 * @returns {Promise<User | null>} null if the user does not exist
 */
export async function pairWallet(userId, walletAddress, db = pool) {
  const { rows } = await db.query(
    `UPDATE users SET wallet_address = $2, wallet_paired_at = now()
     WHERE id = $1 RETURNING ${COLUMNS}`,
    [userId, toAddress(walletAddress)],
  );
  return mapUser(rows[0]);
}

/** @returns {Promise<User | null>} */
export async function unpairWallet(userId, db = pool) {
  const { rows } = await db.query(
    `UPDATE users SET wallet_address = NULL, wallet_paired_at = NULL
     WHERE id = $1 RETURNING ${COLUMNS}`,
    [userId],
  );
  return mapUser(rows[0]);
}

/** @param {UserRole} role @returns {Promise<User | null>} */
export async function setUserRole(userId, role, db = pool) {
  const { rows } = await db.query(`UPDATE users SET role = $2 WHERE id = $1 RETURNING ${COLUMNS}`, [
    userId,
    role,
  ]);
  return mapUser(rows[0]);
}

/**
 * Updates role, department and password in one statement (demo seeding).
 * @param {{ role: UserRole, department: string, passwordHash: string }} input
 * @returns {Promise<User | null>}
 */
export async function updateUserAccess(userId, { role, department, passwordHash }, db = pool) {
  const { rows } = await db.query(
    `UPDATE users SET role = $2, department = $3, password_hash = $4
     WHERE id = $1 RETURNING ${COLUMNS}`,
    [userId, role, department, passwordHash],
  );
  return mapUser(rows[0]);
}

/**
 * Users with the given role, ordered by last name (oracle page: representatives
 * to approve on-chain).
 * @param {UserRole} role
 * @returns {Promise<User[]>}
 */
export async function listUsersByRole(role, db = pool) {
  const { rows } = await db.query(
    `SELECT ${COLUMNS} FROM users WHERE role = $1 ORDER BY last_name, first_name, id`,
    [role],
  );
  return rows.map(mapUser);
}
