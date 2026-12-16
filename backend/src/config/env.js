// Environment variables read by the API gateway, the ingestion engine, the
// Keeper and the admin scripts.

/**
 * Value of an environment variable, or `fallback` when it is not set.
 * Throws if neither exists: a missing setting must stop the process at startup.
 * @param {string} name
 * @param {string | number} [fallback]
 * @returns {string | number}
 */
export function env(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined) throw new Error(`Missing environment variable ${name}`);
  return value;
}

/**
 * Value of an environment variable that has no default (e.g. a private key).
 * Throws if it is not set or empty.
 * @param {string} name
 * @returns {string}
 */
export function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}
