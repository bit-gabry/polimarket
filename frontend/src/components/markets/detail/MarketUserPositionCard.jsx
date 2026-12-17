import React, { useEffect, useState } from 'react';
import { MARKET_STATES } from '../../../config/constants';
import { useAuth } from '../../../contexts/AuthContext';
import { useWeb3 } from '../../../contexts/Web3Context';
import { useToast } from '../../../contexts/ToastContext';
import { web3Service } from '../../../services/web3Service';
import { resolveUserMarketPosition } from '../../../domain/market';
import { getPairedWallet } from '../../../domain/portfolio';
import { formatAppError } from '../../../utils/errorMessages';
import { formatWeiToEth } from '../../../utils/formatters';
import { Card } from '../../common/Card';
import { Button } from '../../common/Button';
import { Badge } from '../../common/Badge';
import { TxHash } from '../../common/TxHash';
import { CheckCircleIcon } from '../../common/Icons';

export function MarketUserPositionCard({ market, stakes }) {
  const { user, portfolio, refreshProfile } = useAuth();
  const { account, signer, isConnected, isCorrectNetwork } = useWeb3();
  const { showToast } = useToast();
  const [localClaim, setLocalClaim] = useState(null);
  const [isClaiming, setIsClaiming] = useState(false);

  const pairedWallet = getPairedWallet(user);
  const position = portfolio.find((p) => Number(p.marketId) === Number(market.id));
  const claim = localClaim ?? position?.claim ?? null;
  const detail = resolveUserMarketPosition(market, stakes, pairedWallet);

  useEffect(() => {
    setLocalClaim(null);
  }, [market.id]);

  if (!pairedWallet || !detail.hasStake) return null;

  const isResolved = detail.isResolved;
  const isCancelled = detail.isCancelled;
  const isPending = market.state === MARKET_STATES.PENDING;
  const hasLoss = BigInt(detail.losingStake) > 0n;
  const canClaim =
    !claim && ((isResolved && detail.hasWinningStake) || (isCancelled && detail.hasStake));
  const paidAmount = claim?.amount ?? detail.claimableAmount;
  const wonAmount = claim?.amount ?? detail.expectedPayout;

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

      <div
        className={`grid grid-cols-1 ${
          isResolved ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
        } divide-y sm:divide-y-0 sm:divide-x divide-line`}
      >
        <div className="px-[18px] py-4">
          <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-ink-3">
            Totale puntate
          </div>
          <div className="mt-1 font-mono text-[20px] font-bold text-ink">
            {formatWeiToEth(detail.total, 4)} ETH
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {BigInt(detail.stakedInFavor) > 0n && (
              <span className="inline-flex items-center rounded-pill border border-favor-border bg-favor-light px-2 py-0.5 text-[11.5px] font-bold text-favor">
                Sì {formatWeiToEth(detail.stakedInFavor, 4)} ETH
              </span>
            )}
            {BigInt(detail.stakedAgainst) > 0n && (
              <span className="inline-flex items-center rounded-pill border border-against-border bg-against-light px-2 py-0.5 text-[11.5px] font-bold text-against">
                No {formatWeiToEth(detail.stakedAgainst, 4)} ETH
              </span>
            )}
          </div>
        </div>

        {isResolved && (
          <>
            <div className="px-[18px] py-4">
              <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-ink-3">
                Perdite
              </div>
              <div
                className={`mt-1 font-mono text-[20px] font-bold ${
                  hasLoss ? 'text-against' : 'text-ink-3'
                }`}
              >
                {hasLoss ? `${formatWeiToEth(detail.losingStake, 4)} ETH` : 'Nessuna'}
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-ink-3">
                {hasLoss
                  ? 'Puntate sull’esito perdente'
                  : 'Nessuna puntata sull’esito perdente'}
              </p>
            </div>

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
          </>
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
