// Account vocabulary: same values as the user_role enum and the
// users_department CHECK constraint (db/migrations), and as the frontend selects.

/** users.role */
export const USER_ROLES = Object.freeze(['STUDENT', 'REPRESENTATIVE', 'ORACLE_ADMIN']);

/** users.department: short codes of the Politecnico departments. */
export const DEPARTMENTS = Object.freeze(['DEI', 'DMMM', 'DIF', 'DICATECH', 'ARCOD']);
