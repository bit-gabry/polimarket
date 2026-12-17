import React, { useEffect, useState } from 'react';
import { MARKET_OUTCOMES, MARKET_STATES } from '../../../config/constants';
import { useAuth } from '../../../contexts/AuthContext';
import { useWeb3 } from '../../../contexts/Web3Context';
import { useToast } from '../../../contexts/ToastContext';
import { web3Service } from '../../../services/web3Service';
import { resolveUserMarketPosition } from '../../../domain/market';
import { getPairedWallet } from '../../../domain/portfolio';
import { formatAppError } from '../../../utils/errorMessages';
import { formatWeiToEth } from '../../../utils/formatters';
import { formatDate } from '../../../utils/dateUtils';
import { Card } from '../../common/Card';
import { Button } from '../../common/Button';
import { Badge } from '../../common/Badge';
import { TxHash } from '../../common/TxHash';
import { CheckCircleIcon, ChevronDownIcon } from '../../common/Icons';

export function MarketUserPositionCard({ market, stakes }) {
  const { user, portfolio, refreshProfile } = useAuth();
  const { account, signer, isConnected, isCorrectNetwork } = useWeb3();
  const { showToast } = useToast();
  const [localClaim, setLocalClaim] = useState(null);
  const [isClaiming, setIsClaiming] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  const pairedWallet = getPairedWallet(user);
  const position = portfolio.find((p) => Number(p.marketId) === Number(market.id));
  const claim = localClaim ?? position?.claim ?? null;
  const detail = resolveUserMarketPosition(market, stakes, pairedWallet);

  useEffect(() => {
    setLocalClaim(null);
    setIsHistoryOpen(false);
  }, [market.id]);

  if (!pairedWallet || !detail.hasStake) return null;

  const isResolved = detail.isResolved;
  const isCancelled = detail.isCancelled;
  const isPending = market.state === MARKET_STATES.PENDING;
  const isClosed = isResolved || isCancelled || isPending;
  const canClaim =
    !claim && ((isResolved && detail.hasWinningStake) || (isCancelled && detail.hasStake));
  const paidAmount = claim?.amount ?? detail.claimableAmount;
  const wonAmount = claim?.amount ?? detail.expectedPayout;
  const history = [...detail.userStakes].reverse();
  const historyId = `market-user-stakes-${market.id}`;

  const handleClaim = async () => {
    const action = isCancelled ? 'rimborso' : 'vincita';
    if (!signer || !isConnected) {
      showToast(`Collega il wallet per riscuotere la ${action}`);
      return;
    }
    if (!isCorrectNetwork) {
      showToast('Seleziona la rete Hardhat locale per riscuotere.');
      return;
    }
    if (account && account.toLowerCase() !== pairedWallet.toLowerCase()) {
      showToast('Collega il wallet associato al tuo account per riscuotere.');
      return;
    }

    setIsClaiming(true);
    try {
      const { receipt, amount } = await web3Service.claim(market.contractAddress, signer);
      const paid = amount === null ? detail.claimableAmount : amount.toString();
      setLocalClaim({ amount: paid, txHash: receipt.hash });
      showToast(
        `${isCancelled ? 'Rimborso' : 'Vincita'} di ${formatWeiToEth(paid, 4)} ETH ${
          isCancelled ? 'riscosso' : 'riscossa'
        }`
      );
      refreshProfile();
      window.setTimeout(() => refreshProfile(), 4000);
    } catch (err) {
      showToast(formatAppError(err, 'Errore durante la riscossione.'));
    } finally {
      setIsClaiming(false);
    }
  };

  const status = isResolved
    ? detail.hasWinningStake
      ? { label: 'Hai vinto', variant: 'success' }
      : { label: 'Hai perso', variant: 'resolved-no' }
    : isCancelled
    ? { label: 'Rimborso', variant: 'cat' }
    : isPending
    ? { label: 'In attesa esito', variant: 'pending' }
    : { label: 'Puntate aperte', variant: 'open' };

  return (
    <Card className="mb-5 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-[18px] py-3.5">
        <div>
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
            La tua posizione
          </div>
          <div className="mt-0.5 font-display text-[17px] font-bold tracking-tight text-primary">
            Puntate e risultato
          </div>
        </div>
        <Badge variant={status.variant}>{status.label}</Badge>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-line">
        <div className="px-[18px] py-4">
          <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-ink-3">
            Totale puntate
          </div>
          <div className="mt-1 font-mono text-[20px] font-bold text-ink">
            {formatWeiToEth(detail.total, 4)} ETH
          </div>

          {!isClosed && (
            <>
              <button
                type="button"
                aria-expanded={isHistoryOpen}
                aria-controls={historyId}
                onClick={() => setIsHistoryOpen((open) => !open)}
                className="mt-2 inline-flex items-center gap-1.5 rounded-control border border-line bg-canvas px-2.5 py-1 text-[12px] font-semibold text-ink-2 hover:border-line-strong hover:text-ink transition-colors"
              >
                Storico puntate ({detail.userStakes.length})
                <ChevronDownIcon
                  className={`w-3.5 h-3.5 transition-transform ${isHistoryOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {isHistoryOpen && (
                <div
                  id={historyId}
                  className="mt-2 divide-y divide-line overflow-hidden rounded-control border border-line bg-canvas"
                >
                  {history.map((stake, idx) => (
                    <div key={stake.txHash || idx} className="px-3 py-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={stake.outcome === MARKET_OUTCOMES.IN_FAVOR ? 'open' : 'resolved-no'}>
                            {stake.outcome === MARKET_OUTCOMES.IN_FAVOR ? 'Sì' : 'No'}
                          </Badge>
                          {stake.blockTime && (
                            <span className="text-[11px] text-ink-3">{formatDate(stake.blockTime)}</span>
                          )}
                        </div>
                        <span className="flex-none font-mono text-[12.5px] font-bold text-ink">
                          {formatWeiToEth(stake.amount, 4)} ETH
                        </span>
                      </div>
                      {stake.txHash && (
                        <div className="mt-1">
                          <TxHash hash={stake.txHash} />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {isResolved && (
          <div className="px-[18px] py-4">
            <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-ink-3">
              Vincita
            </div>
            {detail.hasWinningStake ? (
              <>
                <div className="mt-1 font-mono text-[20px] font-bold text-favor">
                  {formatWeiToEth(wonAmount, 4)} ETH
                </div>
                {claim ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
                    <Badge variant="success">Riscossa</Badge>
                    {claim.txHash && <TxHash hash={claim.txHash} />}
                  </div>
                ) : (
                  <>
                    <p className="mt-1 text-[12px] leading-relaxed text-ink-3">
                      Importo disponibile on-chain
                    </p>
                    <Button
                      variant="favor"
                      size="sm"
                      icon={CheckCircleIcon}
                      isLoading={isClaiming}
                      disabled={!canClaim}
                      onClick={handleClaim}
                      className="mt-2.5 w-full"
                    >
                      Riscuoti vincita
                    </Button>
                  </>
                )}
              </>
            ) : (
              <>
                <div className="mt-1 font-mono text-[20px] font-bold text-ink-3">Nessuna</div>
                <p className="mt-1 text-[12px] leading-relaxed text-ink-3">
                  Nessuna puntata vincente
                </p>
              </>
            )}
          </div>
        )}

        {isCancelled && (
          <div className="px-[18px] py-4">
            <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-ink-3">
              Rimborso
            </div>
            <div className="mt-1 font-mono text-[20px] font-bold text-primary">
              {formatWeiToEth(paidAmount, 4)} ETH
            </div>
            {claim ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
                <Badge variant="success">Riscosso</Badge>
                {claim.txHash && <TxHash hash={claim.txHash} />}
              </div>
            ) : (
              <>
                <p className="mt-1 text-[12px] leading-relaxed text-ink-3">
                  Rimborso integrale delle puntate
                </p>
                <Button
                  variant="favor"
                  size="sm"
                  icon={CheckCircleIcon}
                  isLoading={isClaiming}
                  disabled={!canClaim}
                  onClick={handleClaim}
                  className="mt-2.5 w-full"
                >
                  Riscuoti rimborso
                </Button>
              </>
            )}
          </div>
        )}

        {!isResolved && !isCancelled && (
          <div className="px-[18px] py-4">
            <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-ink-3">
              Stato
            </div>
            <div className="mt-1 font-display text-[17px] font-bold text-primary">
              {isPending ? 'In attesa dell’esito' : 'Puntate aperte'}
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-ink-3">
              {isPending
                ? 'La prova è in corso: vincita o perdita saranno calcolate alla risoluzione.'
                : 'Il risultato sarà calcolato alla chiusura del mercato.'}
            </p>
          </div>
        )}
      </div>
    </Card>
  );
}
