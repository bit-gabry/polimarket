import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useWeb3 } from '../contexts/Web3Context';
import { useToast } from '../contexts/ToastContext';
import { web3Service } from '../services/web3Service';
import { publishDraft } from '../services/publishDraft';
import { MARKET_STATES } from '../config/constants';
import { PortfolioChart } from '../components/charts/PortfolioChart';
import { WalletConnectModal } from '../components/modals/WalletConnectModal';
import { MarketStateBadge } from '../components/markets/MarketStateBadge';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { formatEthAddress, formatWeiToEth } from '../utils/formatters';
import { formatDate } from '../utils/dateUtils';
import {
  WalletIcon,
  CopyIcon,
  CheckIcon,
  LogOutIcon,
} from '../components/common/Icons';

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
  const { user, role, portfolio, drafts, logout, refreshProfile } = useAuth();
  const { account, signer, provider } = useWeb3();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('active');
  // claims sent from this page, shown at once: the read model catches up later
  const [claimedIds, setClaimedIds] = useState(() => new Set());
  const [walletBalance, setWalletBalance] = useState('0.00');
  const [copied, setCopied] = useState(false);
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [claimingId, setClaimingId] = useState(null);
  const [publishingId, setPublishingId] = useState(null);

  useEffect(() => {
    async function loadBalance() {
      if (provider && account) {
        try {
          const bal = await provider.getBalance(account);
          setWalletBalance(formatWeiToEth(bal.toString(), 4));
        } catch {
          setWalletBalance('0.00');
        }
      }
    }
    loadBalance();
  }, [provider, account]);

  // GET /users/me returns the on-chain positions of the paired wallet.
  const positions = portfolio;

  const displayAddress = user?.walletAddress || account || '';
  const fullName =
    user?.firstName && user?.lastName
      ? `${user.firstName} ${user.lastName}`
      : user?.email?.split('@')[0] || 'Utente PoliBa';
  const initials =
    user?.firstName && user?.lastName
      ? `${user.firstName[0]}${user.lastName[0]}`.toUpperCase()
      : (user?.email?.[0] || 'U').toUpperCase();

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
      await web3Service.claim(position.contractAddress, signer);
      setClaimedIds((prev) => new Set(prev).add(position.marketId));
      showToast(position.state === MARKET_STATES.CANCELLED ? 'Rimborso riscosso' : 'Vincita riscossa con successo');
      // the claim reaches the read model after a few blocks
      setTimeout(() => refreshProfile(), 4000);
    } catch (err) {
      showToast(err.reason || err.message || 'Errore durante la riscossione');
    } finally {
      setClaimingId(null);
    }
  };

  // Drafts saved without a market (e.g. the signature was refused): publish them now
  const handlePublishDraft = async (draft) => {
    setPublishingId(draft.id);
    try {
      await publishDraft(draft, { signer, account });
      showToast('Mercato pubblicato on-chain');
      // the ingestion engine links the market to the draft within a few blocks
      setTimeout(() => refreshProfile(), 3000);
    } catch (err) {
      showToast(err.reason || err.shortMessage || err.message || 'Pubblicazione non riuscita');
    } finally {
      setPublishingId(null);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="max-w-[1020px] mx-auto space-y-[18px]">
      <div>
        <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-brand-500 mb-1">
          Scheda Studente PoliBa &amp; Portfolio
        </div>
        <h1 className="font-display text-[30px] font-bold tracking-tight text-primary">Profilo</h1>
        <p className="text-ink-2 text-[14.5px] mt-1">
          Identità Politecnico di Bari, saldo wallet e posizioni attive
        </p>
      </div>

      <Card className="p-[22px] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-primary border-2 border-brand-500 text-surface font-display text-[19px] font-bold flex items-center justify-center flex-none">
            {initials}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-display text-xl font-bold text-primary">{fullName}</span>
              <Badge variant="accent">Verificato PoliBa</Badge>
              <Badge variant={role?.toLowerCase()}>{role}</Badge>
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

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            icon={WalletIcon}
            onClick={() => setIsWalletModalOpen(true)}
          >
            {user?.walletAddress ? 'Cambia wallet' : 'Collega wallet'}
          </Button>
          <Button variant="outline" size="sm" icon={LogOutIcon} onClick={handleLogout}>
            Esci
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <Card className="p-[18px]">
          <div className="text-[13px] font-semibold text-ink-2">Saldo wallet</div>
          <div className="font-display text-2xl font-bold text-primary mt-1">
            {walletBalance} <span className="font-mono text-[13.5px] font-bold">ETH</span>
          </div>
          <div className="text-xs text-ink-3 mt-1">Rete connessa</div>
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

        <Card className="p-[18px]">
          <div className="text-[13px] font-semibold text-ink-2">Stato SIWE</div>
          <div className="font-display text-xl font-bold text-primary mt-1">
            {user?.walletAddress ? 'Associato' : 'Da associare'}
          </div>
          <div className="text-xs text-ink-3 mt-1">ERC-4361 Ethereum</div>
        </Card>
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
          <div>
            <div className="text-[13px] font-semibold text-ink-2">Andamento portfolio</div>
            <div className="font-display text-[21px] font-bold text-primary mt-0.5">
              {walletBalance} ETH
            </div>
          </div>
          <Badge variant="cat">Hardhat</Badge>
        </div>
        <PortfolioChart history={[]} currentTotal={parseFloat(walletBalance) || 0} />
      </Card>

      {drafts.length > 0 && (
        <Card>
          <div className="px-[18px] pt-4 pb-3 border-b border-line">
            <div className="font-display text-[16.5px] font-bold text-primary">Le mie proposte</div>
            <div className="text-xs text-ink-3 mt-0.5">
              Una bozza diventa un mercato quando la firmi on-chain con il wallet abilitato
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-surface-subtle border-b border-line font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
                  <th className="text-left py-2.5 px-[18px]">Proposta</th>
                  <th className="text-left py-2.5 px-[18px]">Chiusura puntate</th>
                  <th className="text-right py-2.5 px-[18px]">Stato</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-[13.5px]">
                {drafts.map((draft) => {
                  const expired = new Date(draft.deadline).getTime() <= Date.now();
                  return (
                    <tr key={draft.id} className="hover:bg-canvas">
                      <td className="py-3 px-[18px] font-bold text-ink">{draft.title}</td>
                      <td className="py-3 px-[18px] text-ink-3">{formatDate(draft.deadline)}</td>
                      <td className="py-3 px-[18px] text-right">
                        {draft.marketId ? (
                          <Link to={`/markets/${draft.marketId}`} className="font-semibold text-brand-500 hover:underline">
                            Pubblicata
                          </Link>
                        ) : expired ? (
                          <Badge variant="cat">Scaduta</Badge>
                        ) : (
                          <Button
                            size="sm"
                            variant="accent"
                            isLoading={publishingId === draft.id}
                            onClick={() => handlePublishDraft(draft)}
                          >
                            Pubblica on-chain
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Card>
        <div className="flex gap-1.5 px-4 border-b border-line overflow-x-auto">
          {[
            ['active', `Posizioni attive (${activePositions.length})`],
            ['history', `Storico & Riscossioni (${closedPositions.length})`],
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
                Esplora i mercati aperti del Politecnico per registrare la tua prossima previsione.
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
                    <th className="text-right py-2.5 px-[18px]">Azione</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-[13.5px]">
                  {closedPositions.map((position) => (
                    <tr key={position.marketId} className="hover:bg-canvas">
                      <td className="py-3 px-[18px] font-bold text-ink">{position.title}</td>
                      <td className="py-3 px-[18px]">
                        <MarketStateBadge state={position.state} />
                      </td>
                      <td className="py-3 px-[18px] text-ink-3">{formatDate(position.resolutionDeadline)}</td>
                      <td className="py-3 px-[18px] text-right">
                        {position.claim || claimedIds.has(position.marketId) ? (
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
                  ))}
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
      </Card>

      <WalletConnectModal
        isOpen={isWalletModalOpen}
        onClose={() => setIsWalletModalOpen(false)}
        onSuccess={() => refreshProfile()}
      />
    </div>
  );
}
