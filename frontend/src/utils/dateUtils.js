// Date and time formatting utilities

export function formatDate(timestamp) {
  if (!timestamp) return 'N/A';
  const date = typeof timestamp === 'number' && timestamp < 1e12
    ? new Date(timestamp * 1000)
    : new Date(timestamp);
  
  if (isNaN(date.getTime())) return 'N/A';

  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTimeRemaining(targetTimestamp) {
  if (!targetTimestamp) return 'Ended';
  const targetDate = typeof targetTimestamp === 'number' && targetTimestamp < 1e12
    ? new Date(targetTimestamp * 1000)
    : new Date(targetTimestamp);
  
  const now = new Date();
  const diffMs = targetDate.getTime() - now.getTime();

  if (diffMs <= 0) return 'Closed';

  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${minutes}m left`;
  return `${minutes}m left`;
}

export function isPast(timestamp) {
  if (!timestamp) return false;
  const date = typeof timestamp === 'number' && timestamp < 1e12
    ? new Date(timestamp * 1000)
    : new Date(timestamp);
  return date.getTime() <= Date.now();
}
