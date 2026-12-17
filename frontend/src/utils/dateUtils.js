// Date and time formatting utilities

const pad2 = (n) => String(n).padStart(2, '0');

/**
 * Parses a Unix timestamp (seconds or milliseconds) or ISO date string into a valid `Date`.
 * @param {number|string|Date|null|undefined} timestamp
 * @returns {Date | null}
 */
export function parseTimestamp(timestamp) {
  if (!timestamp) return null;
  const date =
    typeof timestamp === 'number' && timestamp < 1e12
      ? new Date(timestamp * 1000)
      : new Date(timestamp);
  return isNaN(date.getTime()) ? null : date;
}

/**
 * Formats a timestamp into a short US English date/time label (`'N/A'` if invalid).
 * @param {number|string|Date|null|undefined} timestamp
 * @returns {string}
 */
export function formatDate(timestamp) {
  const date = parseTimestamp(timestamp);
  if (!date) return 'N/A';

  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Returns a human-readable countdown string (`'2d 3h left'`, `'Closed'`, `'Ended'`).
 * @param {number|string|Date|null|undefined} targetTimestamp
 * @param {number} [now]
 * @returns {string}
 */
export function formatTimeRemaining(targetTimestamp, now = Date.now()) {
  if (!targetTimestamp) return 'Ended';
  const targetDate = parseTimestamp(targetTimestamp);
  if (!targetDate) return 'Ended';

  const diffMs = targetDate.getTime() - now;
  if (diffMs <= 0) return 'Closed';

  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${minutes}m left`;
  return `${minutes}m left`;
}

/**
 * Returns `true` if `timestamp` is in the past relative to `now`.
 * @param {number|string|Date|null|undefined} timestamp
 * @param {number} [now]
 * @returns {boolean}
 */
export function isPast(timestamp, now = Date.now()) {
  const date = parseTimestamp(timestamp);
  if (!date) return false;
  return date.getTime() <= now;
}

/**
 * Builds a `YYYY-MM-DDTHH:mm` local datetime string `daysFromNow` days after `now`.
 * @param {number} daysFromNow
 * @param {number} [now]
 * @returns {string}
 */
export function toLocalDateTimeInput(daysFromNow, now = Date.now()) {
  const d = new Date(now + daysFromNow * 864e5);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/**
 * Formats a date input string into a short US English locale string (`'-'` if empty).
 * @param {string|null|undefined} value
 * @returns {string}
 */
export function formatLocalDateTime(value) {
  return value
    ? new Date(value).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' })
    : '-';
}
