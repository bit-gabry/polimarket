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
    const action = isCancelled ? 'refund' : 'winnings';
    if (!signer || !isConnected) {
      showToast(`Connect the wallet to claim the ${action}`);
      return;
    }
    if (!isCorrectNetwork) {
      showToast('Select the local Hardhat network to claim.');
      return;
    }
    if (account && account.toLowerCase() !== pairedWallet.toLowerCase()) {
      showToast('Connect the wallet linked to your account to claim.');
      return;
    }

    setIsClaiming(true);
    try {
      const { receipt, amount } = await web3Service.claim(market.contractAddress, signer);
      const paid = amount === null ? detail.claimableAmount : amount.toString();
      setLocalClaim({ amount: paid, txHash: receipt.hash });
      showToast(
        `${isCancelled ? 'Refund' : 'Winnings'} of ${formatWeiToEth(paid, 4)} ETH ${
          isCancelled ? 'claimed' : 'claimed'
        }`
      );
      refreshProfile();
      window.setTimeout(() => refreshProfile(), 4000);
    } catch (err) {
      showToast(formatAppError(err, 'Error while claiming.'));
    } finally {
      setIsClaiming(false);
    }
  };

  const status = isResolved
    ? detail.hasWinningStake
      ? { label: 'You won', variant: 'success' }
      : { label: 'You lost', variant: 'resolved-no' }
    : isCancelled
    ? { label: 'Refund', variant: 'cat' }
    : isPending
    ? { label: 'Awaiting outcome', variant: 'pending' }
    : { label: 'Betting open', variant: 'open' };

  return (
    <Card className="mb-5 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-[18px] py-3.5">
        <div>
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
            Your position
          </div>
          <div className="mt-0.5 font-display text-[17px] font-bold tracking-tight text-primary">
            Bets and result
          </div>
        </div>
        <Badge variant={status.variant}>{status.label}</Badge>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-line">
        <div className="px-[18px] py-4">
          <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-ink-3">
            Total bets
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
                Bet history ({detail.userStakes.length})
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
                            {stake.outcome === MARKET_OUTCOMES.IN_FAVOR ? 'Yes' : 'No'}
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
              Winnings
            </div>
            {detail.hasWinningStake ? (
              <>
                <div className="mt-1 font-mono text-[20px] font-bold text-favor">
                  {formatWeiToEth(wonAmount, 4)} ETH
                </div>
                {claim ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
                    <Badge variant="success">Claimed</Badge>
                    {claim.txHash && <TxHash hash={claim.txHash} />}
                  </div>
                ) : (
                  <>
                    <p className="mt-1 text-[12px] leading-relaxed text-ink-3">
                      Amount available on-chain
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
                      Claim winnings
                    </Button>
                  </>
                )}
              </>
            ) : (
              <>
                <div className="mt-1 font-mono text-[20px] font-bold text-ink-3">None</div>
                <p className="mt-1 text-[12px] leading-relaxed text-ink-3">
                  No winning bet
                </p>
              </>
            )}
          </div>
        )}

        {isCancelled && (
          <div className="px-[18px] py-4">
            <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-ink-3">
              Refund
            </div>
            <div className="mt-1 font-mono text-[20px] font-bold text-primary">
              {formatWeiToEth(paidAmount, 4)} ETH
            </div>
            {claim ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-ink-3">
                <Badge variant="success">Claimed</Badge>
                {claim.txHash && <TxHash hash={claim.txHash} />}
              </div>
            ) : (
              <>
                <p className="mt-1 text-[12px] leading-relaxed text-ink-3">
                  Full refund of bets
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
                  Claim refund
                </Button>
              </>
            )}
          </div>
        )}

        {!isResolved && !isCancelled && (
          <div className="px-[18px] py-4">
            <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-ink-3">
              Status
            </div>
            <div className="mt-1 font-display text-[17px] font-bold text-primary">
              {isPending ? 'Awaiting outcome' : 'Betting open'}
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-ink-3">
              {isPending
                ? 'The trial is in progress: winnings or losses will be calculated at resolution.'
                : 'The result will be calculated when the market closes.'}
            </p>
          </div>
        )}
      </div>
    </Card>
  );
}
