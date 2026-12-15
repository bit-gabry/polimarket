import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { JsonRpcProvider } from 'ethers';
import { useAuth } from '../contexts/AuthContext';
import { useWeb3 } from '../contexts/Web3Context';
import { useToast } from '../contexts/ToastContext';
import { useMarketEvents } from '../contexts/SocketContext';
import { web3Service } from '../services/web3Service';
import { configService } from '../services/configService';
import { authService } from '../services/authService';
import { MARKET_STATES } from '../config/constants';
import { MarketStateBadge } from '../components/markets/MarketStateBadge';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { TxHash } from '../components/common/TxHash';
import { formatEthAddress, formatWeiToEth } from '../utils/formatters';
import { formatDate } from '../utils/dateUtils';
import { CopyIcon, CheckIcon } from '../components/common/Icons';
import { formatAppError } from '../utils/errorMessages';

const ROLE_LABELS = {
  ORACLE_ADMIN: 'ORACLE',
  REPRESENTATIVE: 'RAPPRESENTANTE',
  STUDENT: 'STUDENT',
};

function formatTitleCase(value) {
  return String(value || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

function positionSummary(position) {
  const inFavor = BigInt(position.stakedInFavor || 0);
  const against = BigInt(position.stakedAgainst || 0);
  const side = inFavor > 0n && against > 0n ? 'both' : inFavor > 0n ? 'yes' : 'no';
  return {
    side,
    amount: (inFavor + against).toString(),
    label: side === 'both' ? 'Misto' : side === 'yes' ? 'Sì' : 'No',
    variant: side === 'both' ? 'cat' : side === 'yes' ? 'open' : 'resolved-no',
  };
}

/** What claim() would pay: winning side if RESOLVED, everything if CANCELLED. */
function hasEntitlement(position) {
  const inFavor = BigInt(position.stakedInFavor || 0);
  const against = BigInt(position.stakedAgainst || 0);
  if (position.state === MARKET_STATES.CANCELLED) return inFavor + against > 0n;
  if (position.state !== MARKET_STATES.RESOLVED) return false;
  return position.winningOutcome === 'IN_FAVOR' ? inFavor > 0n : against > 0n;
}

export function ProfilePage() {
  const { user, role, portfolio, refreshProfile } = useAuth();

  const { signer } = useWeb3();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('active');
  // claims sent from this page (marketId -> { amount, txHash }), shown at once:
  // the read model catches up later
  const [localClaims, setLocalClaims] = useState({});
  const [walletBalance, setWalletBalance] = useState('—');
  const [movements, setMovements] = useState([]);
  const [copied, setCopied] = useState(false);
  const [claimingId, setClaimingId] = useState(null);

  // Balance of the wallet paired with the account, read from the node through a
  // read-only provider: it does not depend on the account active in the browser wallet.
  const pairedWallet = user?.walletAddress || user?.wallet_address || '';
  const loadBalance = useCallback(async () => {
    if (!pairedWallet) {
      setWalletBalance('—');
      return;
    }
    let readProvider;
    try {
      const { rpcUrl } = await configService.get();
      readProvider = new JsonRpcProvider(rpcUrl);
      const bal = await readProvider.getBalance(pairedWallet);
      setWalletBalance(formatWeiToEth(bal.toString(), 4));
    } catch {
      setWalletBalance('—');
    } finally {
      readProvider?.destroy();
    }
  }, [pairedWallet]);

  useEffect(() => {
    loadBalance();
  }, [loadBalance]);

  // positions, pools, market states and the paired wallet balance follow the chain
  useMarketEvents(
    (event) => {
      refreshProfile();
      const isOwnStake =
        event?.type === 'stake:confirmed' &&
        String(event.userAddress || '').toLowerCase() === pairedWallet.toLowerCase();
      if (!event || isOwnStake) loadBalance();
    },
    {
      types: ['stake:confirmed', 'odds:updated', 'market:stateChanged'],
    },
  );

  // stakes and claims of the paired wallet, reloaded with the portfolio
  useEffect(() => {
    let active = true;
    authService
      .getMovements()
      .then((data) => {
        if (active) setMovements(data?.movements ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [portfolio]);

  // GET /users/me returns the on-chain positions of the paired wallet.
  const positions = portfolio;

  const displayAddress = pairedWallet;
  const formattedFirstName = formatTitleCase(user?.firstName);
  const formattedLastName = formatTitleCase(user?.lastName);
  const fullName =
    formattedFirstName && formattedLastName
      ? `${formattedFirstName} ${formattedLastName}`
      : user?.email?.split('@')[0] || 'Utente';
  const initials =
    formattedFirstName && formattedLastName
      ? `${formattedFirstName[0]}${formattedLastName[0]}`
      : (user?.email?.[0] || 'U').toUpperCase();
  const roleLabel = ROLE_LABELS[role] || role;

  const activePositions = positions.filter(
    (p) => p.state === MARKET_STATES.OPEN || p.state === MARKET_STATES.PENDING
  );
  const closedPositions = positions.filter(
    (p) => p.state === MARKET_STATES.RESOLVED || p.state === MARKET_STATES.CANCELLED
  );

  const handleCopyAddress = async () => {
    if (!displayAddress) return;
    try {
      await navigator.clipboard.writeText(displayAddress);
      setCopied(true);
      showToast('Indirizzo copiato negli appunti');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Impossibile copiare l’indirizzo');
    }
  };

  const handleClaim = async (position) => {
    if (!signer) {
      showToast('Collega il wallet per riscuotere la vincita');
      return;
    }
    setClaimingId(position.marketId);
    try {
      const { receipt, amount } = await web3Service.claim(position.contractAddress, signer);
      const paid = amount === null ? null : amount.toString();
      setLocalClaims((prev) => ({ ...prev, [position.marketId]: { amount: paid, txHash: receipt.hash } }));
      const isRefund = position.state === MARKET_STATES.CANCELLED;
      const what = paid === null ? '' : ` di ${formatWeiToEth(paid, 4)} ETH`;
      showToast(
        `${isRefund ? `Rimborso${what} riscosso` : `Vincita${what} riscossa`} · tx ${formatEthAddress(receipt.hash, 8, 6)}`
      );
      loadBalance();
      // the claim reaches the read model after a few blocks
      setTimeout(() => refreshProfile(), 4000);
    } catch (err) {
      showToast(formatAppError(err, 'Errore durante la riscossione.'));
    } finally {
      setClaimingId(null);
    }
  };

  return (
    <div className="max-w-[1020px] mx-auto space-y-[18px]">
      <div>
        <h1 className="font-display text-[30px] font-bold tracking-tight text-primary">Profilo</h1>
      </div>

      <Card className="p-[22px] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-primary border-2 border-brand-500 text-surface font-display text-[19px] font-bold flex items-center justify-center flex-none">
            {initials}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-display text-xl font-bold text-primary">{fullName}</span>
              <Badge variant={role?.toLowerCase()}>{roleLabel}</Badge>
            </div>
            <div className="text-[13.5px] text-ink-2 mt-0.5">{user?.email || '—'}</div>
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span
                className={`w-2 h-2 rounded-full ${
                  displayAddress ? 'bg-favor' : 'bg-brand-500'
                }`}
              />
              <span className="font-mono text-[13px] font-bold text-ink">
                {displayAddress ? formatEthAddress(displayAddress, 6, 4) : 'Nessun wallet associato'}
              </span>
              {displayAddress && (
                <button
                  type="button"
                  onClick={handleCopyAddress}
                  className={`inline-flex items-center gap-1.5 h-[30px] px-2.5 rounded-control border text-xs font-semibold transition-colors ${
                    copied
                      ? 'bg-favor-light border-favor-border text-favor'
                      : 'bg-canvas border-line text-ink-2 hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {copied ? <CheckIcon className="w-3.5 h-3.5" /> : <CopyIcon className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copiato' : 'Copia indirizzo'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        <Card className="p-[18px]">
          <div className="text-[13px] font-semibold text-ink-2">Saldo wallet associato</div>
          <div className="font-display text-2xl font-bold text-primary mt-1">
            {walletBalance} <span className="font-mono text-[13.5px] font-bold">ETH</span>
          </div>
          <div className="text-xs text-ink-3 mt-1">Wallet collegato all&apos;account</div>
        </Card>

        <Card className="p-[18px]">
          <div className="text-[13px] font-semibold text-ink-2">Posizioni attive</div>
          <div className="font-display text-2xl font-bold text-primary mt-1">
            {activePositions.length}
          </div>
          <div className="text-xs text-ink-3 mt-1">Mercati aperti o in verifica</div>
        </Card>

        <Card className="p-[18px]">
          <div className="text-[13px] font-semibold text-ink-2">Posizioni chiuse</div>
          <div className="font-display text-2xl font-bold text-primary mt-1">
            {closedPositions.length}
          </div>
          <div className="text-xs text-ink-3 mt-1">Mercati risolti o annullati</div>
        </Card>

      </div>

      <Card>
        <div className="flex gap-1.5 px-4 border-b border-line overflow-x-auto">
          {[
            ['active', `Posizioni attive (${activePositions.length})`],
            ['history', `Storico & Riscossioni (${closedPositions.length})`],
            ['movements', `Movimenti (${movements.length})`],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`py-3 px-3.5 text-[13.5px] font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors ${
                activeTab === key
                  ? 'text-brand-500 border-brand-500'
                  : 'text-ink-2 border-transparent hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'active' && (
          activePositions.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-surface-subtle border-b border-line font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
                    <th className="text-left py-2.5 px-[18px]">Mercato</th>
                    <th className="text-left py-2.5 px-[18px]">Stato</th>
                    <th className="text-left py-2.5 px-[18px]">Lato</th>
                    <th className="text-right py-2.5 px-[18px]">Puntata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-[13.5px]">
                  {activePositions.map((position) => {
                    const summary = positionSummary(position);
                    return (
                      <tr key={position.marketId} className="hover:bg-canvas">
                        <td className="py-3 px-[18px]">
                          <Link to={`/markets/${position.marketId}`} className="font-bold text-ink hover:text-primary">
                            {position.title}
                          </Link>
                        </td>
                        <td className="py-3 px-[18px]">
                          <MarketStateBadge state={position.state} />
                        </td>
                        <td className="py-3 px-[18px]">
                          <Badge variant={summary.variant}>{summary.label}</Badge>
                        </td>
                        <td className="py-3 px-[18px] text-right font-mono">
                          {formatWeiToEth(summary.amount, 3)} ETH
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-12 px-5 text-center">
              <div className="font-bold text-primary">Nessuna posizione attiva</div>
              <p className="text-xs text-ink-3 mt-1">
                Esplora i mercati aperti per registrare la tua prossima previsione.
              </p>
            </div>
          )
        )}

        {activeTab === 'history' && (
          closedPositions.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-surface-subtle border-b border-line font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
                    <th className="text-left py-2.5 px-[18px]">Mercato</th>
                    <th className="text-left py-2.5 px-[18px]">Stato</th>
                    <th className="text-left py-2.5 px-[18px]">Data</th>
                    <th className="text-right py-2.5 px-[18px]">Importo</th>
                    <th className="text-left py-2.5 px-[18px]">Tx</th>
                    <th className="text-right py-2.5 px-[18px]">Azione</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-[13.5px]">
                  {closedPositions.map((position) => {
                    const claim = position.claim ?? localClaims[position.marketId] ?? null;
                    const isCancelled = position.state === MARKET_STATES.CANCELLED;
                    // Before the refund is claimed, a cancelled market still shows the
                    // reimbursable stake and the transaction of the original stake.
                    const refundAmount = isCancelled
                      ? (
                          BigInt(position.stakedInFavor || 0) + BigInt(position.stakedAgainst || 0)
                        ).toString()
                      : null;
                    const stakeTxHash = isCancelled
                      ? movements.find(
                          (m) => m.type === 'STAKE' && m.marketId === position.marketId,
                        )?.txHash
                      : null;
                    const amount = claim?.amount || refundAmount;
                    const txHash = claim?.txHash || stakeTxHash;
                    return (
                      <tr key={position.marketId} className="hover:bg-canvas">
                        <td className="py-3 px-[18px] font-bold text-ink">{position.title}</td>
                        <td className="py-3 px-[18px]">
                          <MarketStateBadge state={position.state} />
                        </td>
                        <td className="py-3 px-[18px] text-ink-3">{formatDate(position.resolutionDeadline)}</td>
                        <td className="py-3 px-[18px] text-right font-mono">
                          {amount ? `${formatWeiToEth(amount, 4)} ETH` : '—'}
                        </td>
                        <td className="py-3 px-[18px]">
                          {txHash ? <TxHash hash={txHash} /> : <span className="text-ink-3">—</span>}
                        </td>
                        <td className="py-3 px-[18px] text-right">
                          {claim ? (
                            <Badge variant="cat">Riscossa</Badge>
                          ) : !hasEntitlement(position) ? (
                            <Badge variant="resolved-no">Persa</Badge>
                          ) : (
                            <Button
                              size="sm"
                              variant="favor"
                              isLoading={claimingId === position.marketId}
                              onClick={() => handleClaim(position)}
                            >
                              Riscuoti
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-12 px-5 text-center">
              <div className="font-bold text-primary">Nessuno storico disponibile</div>
              <p className="text-xs text-ink-3 mt-1">
                I mercati risolti o annullati a cui partecipi compariranno qui.
              </p>
            </div>
          )
        )}

        {activeTab === 'movements' && (
          movements.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="bg-surface-subtle border-b border-line font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
                    <th className="text-left py-2.5 px-[18px]">Data</th>
                    <th className="text-left py-2.5 px-[18px]">Tipo</th>
                    <th className="text-left py-2.5 px-[18px]">Mercato</th>
                    <th className="text-right py-2.5 px-[18px]">Importo</th>
                    <th className="text-left py-2.5 px-[18px]">Tx</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-[13.5px]">
                  {movements.map((m) => {
                    const isStake = m.type === 'STAKE';
                    const label = isStake
                      ? `Puntata ${m.outcome === 'IN_FAVOR' ? 'Sì' : 'No'}`
                      : m.marketState === MARKET_STATES.CANCELLED
                      ? 'Rimborso'
                      : 'Vincita';
                    const variant = isStake ? (m.outcome === 'IN_FAVOR' ? 'open' : 'resolved-no') : 'cat';
                    return (
                      <tr key={`${m.type}-${m.txHash}`} className="hover:bg-canvas">
                        <td className="py-3 px-[18px] text-ink-3 whitespace-nowrap">{formatDate(m.blockTime)}</td>
                        <td className="py-3 px-[18px]">
                          <Badge variant={variant}>{label}</Badge>
                        </td>
                        <td className="py-3 px-[18px]">
                          <Link to={`/markets/${m.marketId}`} className="font-bold text-ink hover:text-primary">
                            {m.marketTitle}
                          </Link>
                        </td>
                        <td className={`py-3 px-[18px] text-right font-mono whitespace-nowrap ${isStake ? 'text-ink' : 'text-favor'}`}>
                          {isStake ? '−' : '+'}
                          {formatWeiToEth(m.amount, 4)} ETH
                        </td>
                        <td className="py-3 px-[18px]">
                          <TxHash hash={m.txHash} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-12 px-5 text-center">
              <div className="font-bold text-primary">Nessun movimento</div>
              <p className="text-xs text-ink-3 mt-1">Le tue puntate e riscossioni compariranno qui.</p>
            </div>
          )
        )}
      </Card>
    </div>
  );
}