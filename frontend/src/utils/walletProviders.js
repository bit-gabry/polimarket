// Resolve the EIP-1193 provider behind a wallet brand.
//
// Modern wallets announce themselves with EIP-6963
// (eip6963:requestProvider / eip6963:announceProvider). Older ones share
// window.ethereum or expose the other extensions through the providers array.

const RDNS_BY_CODE = {
  MM: ['io.metamask'],
  RB: ['io.rabby'],
  CB: ['com.coinbase.wallet', 'io.coinbase'],
};

export const SUPPORTED_WALLETS = [
  { code: 'RB', name: 'Rabby' },
  { code: 'MM', name: 'MetaMask' },
  { code: 'CB', name: 'Coinbase Wallet' },
];

export const WALLET_LABELS = Object.fromEntries(
  SUPPORTED_WALLETS.map((w) => [w.code, w.name])
);

const announced = new Map();
let listening = false;

function ensureDiscovery() {
  if (listening || typeof window === 'undefined') return;
  listening = true;
  window.addEventListener('eip6963:announceProvider', (event) => {
    const detail = event?.detail;
    const rdns = detail?.info?.rdns;
    if (rdns && detail?.provider) announced.set(rdns, detail.provider);
  });
}

function requestAnnouncements() {
  if (typeof window === 'undefined') return;
  ensureDiscovery();
  window.dispatchEvent(new Event('eip6963:requestProvider'));
}

function matchesLegacy(provider, code) {
  if (!provider) return false;
  if (code === 'RB') return !!provider.isRabby;
  if (code === 'CB') return !!provider.isCoinbaseWallet;
  if (code === 'MM') return !!provider.isMetaMask && !provider.isRabby && !provider.isCoinbaseWallet;
  return false;
}

/**
 * Returns the injected EIP-1193 provider for a wallet code (`'MM' | 'RB' | 'CB'`).
 * Without a code it returns the first available provider.
 * @param {'MM'|'RB'|'CB'} [code]
 * @returns {object | null}
 */
export function getInjectedProvider(code) {
  if (typeof window === 'undefined') return null;
  requestAnnouncements();

  if (code) {
    for (const rdns of RDNS_BY_CODE[code] || []) {
      if (announced.has(rdns)) return announced.get(rdns);
    }
  } else {
    const first = announced.values().next();
    if (!first.done) return first.value;
  }

  const legacy = window.ethereum;
  const legacyProviders = Array.isArray(legacy?.providers) ? legacy.providers : [];
  const candidates = [...legacyProviders, legacy].filter(Boolean);

  if (!code) return candidates[0] || null;

  const legacyMatch = candidates.find((provider) => matchesLegacy(provider, code));
  if (legacyMatch) return legacyMatch;

  // Some browser variants expose a dedicated global instead.
  if (code === 'RB' && window.rabby) return window.rabby;
  if (code === 'CB' && window.coinbaseWalletExtension) return window.coinbaseWalletExtension;

  // A single unknown provider is still usable as the generic MetaMask option.
  if (code === 'MM' && legacy && !legacy.isRabby && !legacy.isCoinbaseWallet) return legacy;

  return null;
}
