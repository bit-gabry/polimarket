// Date and time formatting utilities

const pad2 = (n) => String(n).padStart(2, '0');

export function parseTimestamp(timestamp) {
  if (!timestamp) return null;
  const date =
    typeof timestamp === 'number' && timestamp < 1e12
      ? new Date(timestamp * 1000)
      : new Date(timestamp);
  return isNaN(date.getTime()) ? null : date;
}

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

export function isPast(timestamp, now = Date.now()) {
  const date = parseTimestamp(timestamp);
  if (!date) return false;
  return date.getTime() <= now;
}

export function toLocalDateTimeInput(daysFromNow, now = Date.now()) {
  const d = new Date(now + daysFromNow * 864e5);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatLocalDateTime(value) {
  return value
    ? new Date(value).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })
    : '—';
}
