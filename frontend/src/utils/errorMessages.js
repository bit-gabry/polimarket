// Normalizes API, JSON, wallet, and smart-contract errors into clean messages.

const CONTRACT_REASON_MAP = {
  'creator cannot stake': 'The market creator cannot place bets.',
  'oracle cannot stake': 'Oracle committee members cannot place bets.',
  'betting closed': 'Betting for this market is already closed.',
  'betting period ended': 'The betting period has ended.',
  'market not open': 'The market is not open for betting.',
  'market not pending': 'The market is not yet in the Oracle verification phase.',
  'market already resolved': 'This market has already been resolved.',
  'market cancelled': 'This market has been cancelled.',
  'already attested': 'You have already submitted your attestation for this market.',
  'not an oracle': 'This wallet is not authorized as an Oracle committee member.',
  'not oracle': 'This wallet is not authorized as an Oracle committee member.',
  'not whitelisted': 'This wallet is not enabled as an on-chain representative.',
  'not a whitelisted representative': 'This wallet is not enabled as an on-chain representative.',
  'only representative': 'This operation is restricted to an enabled representative.',
  'only admin': 'This operation is restricted to the contract administrator.',
  'nothing to claim': 'You have no amount to claim on this market.',
  'already claimed': 'You have already claimed the amount due for this market.',
  'zero amount': 'The amount must be greater than zero.',
  'invalid amount': 'The amount entered is not valid.',
  'invalid deadline': 'The dates set for the market are not valid.',
  'deadline passed': 'The set deadline has already passed.',
  'resolution deadline not passed': 'The Oracle verification deadline has not passed yet.',
  'trial not ended': 'The trial period has not ended yet.',
};

const HTTP_STATUS_MAP = {
  400: 'Invalid request. Check the data entered.',
  401: 'Invalid credentials or expired session.',
  403: 'You do not have permission to perform this operation.',
  404: 'Resource not found.',
  409: 'Operation not allowed: conflict with the current state.',
  422: 'The submitted data is not valid.',
  429: 'Too many attempts. Try again in a moment.',
  500: 'Internal server error. Try again later.',
  502: 'Service temporarily unavailable.',
  503: 'Service temporarily unavailable.',
};

function extractFromObject(obj) {
  if (!obj || typeof obj !== 'object') return null;

  if (Array.isArray(obj)) {
    const parts = obj
      .map((item) => (typeof item === 'string' ? item : extractFromObject(item)))
      .filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : null;
  }

  for (const key of ['message', 'error', 'detail', 'reason', 'shortMessage']) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
    if (val && typeof val === 'object') {
      const nested = extractFromObject(val);
      if (nested) return nested;
    }
  }

  if (obj.errors) {
    const nested = extractFromObject(obj.errors);
    if (nested) return nested;
  }

  return null;
}

function tryParseJsonMessage(text) {
  const trimmed = text.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return extractFromObject(parsed);
  } catch {
    return null;
  }
}

function mapContractReason(raw) {
  if (!raw) return null;
  const cleaned = String(raw)
    .replace(/^execution reverted:\s*/i, '')
    .replace(/^VM Exception while processing transaction:\s*reverted with reason string\s*/i, '')
    .replace(/^['"]|['"]$/g, '')
    .trim();

  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();

  for (const [needle, label] of Object.entries(CONTRACT_REASON_MAP)) {
    if (lower.includes(needle)) return label;
  }

  return cleaned;
}

/**
 * Normalizes API, JSON, wallet (EIP-1193), and smart-contract revert errors into
 * user-friendly English messages.
 * @param {unknown} err
 * @param {string} [fallback='Operation failed. Please try again.']
 * @returns {string}
 */
export function formatAppError(err, fallback = 'Operation failed. Please try again.') {
  if (!err) return fallback;

  if (typeof err === 'string') {
    const fromJson = tryParseJsonMessage(err);
    return mapContractReason(fromJson || err) || fallback;
  }

  // Wallet / user rejection (EIP-1193 4001 or ethers v6 ACTION_REJECTED)
  if (
    err.code === 4001 ||
    err.code === 'ACTION_REJECTED' ||
    err?.info?.error?.code === 4001 ||
    /user rejected|user denied|rejected the request/i.test(err.message || '')
  ) {
    return 'Operation cancelled from the wallet.';
  }

  // Common ethers / RPC errors
  if (err.code === 'INSUFFICIENT_FUNDS' || /insufficient funds/i.test(err.message || '')) {
    return 'Insufficient ETH balance in the wallet to complete the operation.';
  }

  if (/nonce too high/i.test(err.message || '')) {
    return 'Wallet nonce out of sync with the local chain. Reset the wallet account (Rabby: Clear Pending Locally) and try again.';
  }

  if (err.code === 'NONCE_EXPIRED' || /nonce too low/i.test(err.message || '')) {
    return 'Transaction out of sync with the wallet. Try again.';
  }

  if (err.code === 'NETWORK_ERROR' || /failed to fetch|networkerror|network request failed/i.test(err.message || '')) {
    return 'Unable to communicate with the server or the blockchain node.';
  }

  // Smart contract revert reason (ethers v6)
  const revertReason =
    err.reason ||
    err?.revert?.args?.[0] ||
    err?.info?.error?.data?.message ||
    err?.info?.error?.message;
  if (typeof revertReason === 'string' && revertReason.trim()) {
    const mapped = mapContractReason(revertReason);
    if (mapped && !mapped.startsWith('{')) return mapped;
  }

  // Structured API payload attached by apiClient
  if (err.data) {
    const extracted =
      typeof err.data === 'string'
        ? tryParseJsonMessage(err.data) || err.data.trim()
        : extractFromObject(err.data);
    if (extracted && !extracted.startsWith('{') && !extracted.startsWith('[')) {
      return mapContractReason(extracted) || extracted;
    }
  }

  // Raw message cleanup (strip ethers JSON suffixes like `(action="...", info={...})`)
  if (typeof err.message === 'string' && err.message.trim()) {
    const fromJson = tryParseJsonMessage(err.message);
    if (fromJson) return mapContractReason(fromJson) || fromJson;

    const withoutEthersDump = err.message
      .replace(/\s*\((?:action|transaction|info|code|data|payload|invocation|revert)=[\s\S]*$/i, '')
      .trim();

    if (withoutEthersDump && !withoutEthersDump.startsWith('{') && !withoutEthersDump.startsWith('[')) {
      const mapped = mapContractReason(withoutEthersDump);
      if (mapped && !/^Request failed with status \d+$/i.test(mapped)) {
        return mapped;
      }
    }
  }

  if (err.status && HTTP_STATUS_MAP[err.status]) {
    return HTTP_STATUS_MAP[err.status];
  }

  return fallback;
}