// Normalizes API, JSON, wallet, and smart-contract errors into clean messages.

const CONTRACT_REASON_MAP = {
  'creator cannot stake': 'Il creatore del mercato non può effettuare puntate.',
  'oracle cannot stake': 'I membri del comitato Oracle non possono effettuare puntate.',
  'betting closed': 'Le puntate per questo mercato sono già chiuse.',
  'betting period ended': 'Il periodo per effettuare puntate è scaduto.',
  'market not open': 'Il mercato non è aperto alle puntate.',
  'market not pending': 'Il mercato non è ancora in fase di verifica Oracle.',
  'market already resolved': 'Questo mercato è già stato risolto.',
  'market cancelled': 'Questo mercato è stato annullato.',
  'already attested': 'Hai già inviato la tua attestazione per questo mercato.',
  'not an oracle': 'Questo wallet non è autorizzato come membro del comitato Oracle.',
  'not oracle': 'Questo wallet non è autorizzato come membro del comitato Oracle.',
  'not whitelisted': 'Questo wallet non è abilitato come rappresentante on-chain.',
  'not a whitelisted representative': 'Questo wallet non è abilitato come rappresentante on-chain.',
  'only representative': 'Operazione consentita solo a un rappresentante abilitato.',
  'only admin': 'Operazione consentita solo all’amministratore del contratto.',
  'nothing to claim': 'Non hai alcun importo da riscuotere su questo mercato.',
  'already claimed': 'Hai già riscosso l’importo spettante per questo mercato.',
  'zero amount': 'L’importo deve essere maggiore di zero.',
  'invalid amount': 'L’importo inserito non è valido.',
  'invalid deadline': 'Le date impostate per il mercato non sono valide.',
  'deadline passed': 'La scadenza impostata è già trascorsa.',
  'resolution deadline not passed': 'La scadenza per la verifica Oracle non è ancora trascorsa.',
  'trial not ended': 'Il periodo di sperimentazione non è ancora terminato.',
};

const HTTP_STATUS_MAP = {
  400: 'Richiesta non valida. Controlla i dati inseriti.',
  401: 'Credenziali non valide o sessione scaduta.',
  403: 'Non hai i permessi per eseguire questa operazione.',
  404: 'Risorsa non trovata.',
  409: 'Operazione non consentita: conflitto con lo stato attuale.',
  422: 'I dati inviati non sono validi.',
  429: 'Troppi tentativi. Riprova tra qualche istante.',
  500: 'Errore interno del server. Riprova più tardi.',
  502: 'Servizio temporaneamente non disponibile.',
  503: 'Servizio temporaneamente non disponibile.',
};

function extractFromObject(obj) {
  if (!obj || typeof obj !== 'object') return null;

  if (Array.isArray(obj)) {
    const parts = obj
      .map((item) => (typeof item === 'string' ? item : extractFromObject(item)))
      .filter(Boolean);
    return parts.length > 0 ? parts.join(' · ') : null;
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
 * user-friendly Italian messages.
 * @param {unknown} err
 * @param {string} [fallback='Operazione non riuscita. Riprova.']
 * @returns {string}
 */
export function formatAppError(err, fallback = 'Operazione non riuscita. Riprova.') {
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
    return 'Operazione annullata dal wallet.';
  }

  // Common ethers / RPC errors
  if (err.code === 'INSUFFICIENT_FUNDS' || /insufficient funds/i.test(err.message || '')) {
    return 'Saldo ETH insufficiente nel wallet per completare l’operazione.';
  }

  if (/nonce too high/i.test(err.message || '')) {
    return 'Nonce del wallet non allineato alla chain locale. Reimposta l’account nel wallet (Rabby: Clear Pending Locally) e riprova.';
  }

  if (err.code === 'NONCE_EXPIRED' || /nonce too low/i.test(err.message || '')) {
    return 'Transazione non sincronizzata con il wallet. Riprova.';
  }

  if (err.code === 'NETWORK_ERROR' || /failed to fetch|networkerror|network request failed/i.test(err.message || '')) {
    return 'Impossibile comunicare con il server o con il nodo blockchain.';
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