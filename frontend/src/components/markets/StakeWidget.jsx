import React, { useState } from 'react';
import { MARKET_STATES, MARKET_OUTCOMES } from '../../config/constants';
import { useWeb3 } from '../../contexts/Web3Context';
import { useAuth } from '../../contexts/AuthContext';
import { web3Service } from '../../services/web3Service';
import { formatWeiToEth, formatOddsMultiplier, formatEthAddress } from '../../utils/formatters';
import { formatDate } from '../../utils/dateUtils';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  CheckIcon,
  ShieldIcon,
  WalletIcon,
} from '../common/Icons';
import { formatAppError } from '../../utils/errorMessages';

export function StakeWidget({ market, initialSide = 'yes', isCreator, isOracle, onStakeSuccess }) {
  const { account, signer, isConnected, isCorrectNetwork, connectWallet, switchNetwork } = useWeb3();
  const { isAuthenticated, user } = useAuth();
  const [step, setStep] = useState(1);
  const [side, setSide] = useState(initialSide);
  const [amount, setAmount] = useState('0.10');
  const [isPending, setIsPending] = useState(false);
  const [confirmedTx, setConfirmedTx] = useState(null);
  const [error, setError] = useState(null);

  const isOpen = market.state === MARKET_STATES.OPEN;
  // stakes are signed only by the wallet paired with the logged-in account
  const pairedWallet = user?.walletAddress?.toLowerCase() ?? null;
  const isPairedWallet = !!account && account.toLowerCase() === pairedWallet;
  const favorEth = parseFloat(formatWeiToEth(market.totalInFavor || '0')) || 0;
  const againstEth = parseFloat(formatWeiToEth(market.totalAgainst || '0')) || 0;
  const totalEth = favorEth + againstEth;
  const pctYes = totalEth > 0 ? Math.round((favorEth / totalEth) * 100) : 50;

  const multYes = formatOddsMultiplier(market.totalInFavor, market.totalPool);
  const multNo = formatOddsMultiplier(market.totalAgainst, market.totalPool);
  const winPool = side === 'yes' ? favorEth : againstEth;
  const numAmt = parseFloat(amount.replace(',', '.')) || 0;
  const estPayout = numAmt > 0 && winPool > 0 ? (numAmt * (totalEth + numAmt)) / (winPool + numAmt) : numAmt;
  const netProfit = Math.max(0, estPayout - numAmt);

  const handleConfirmStake = async () => {
    if (!signer || !isConnected || !isCorrectNetwork) return;
    setIsPending(true);
    setError(null);
    try {
      const signerAddress = (await signer.getAddress()).toLowerCase();
      if (!pairedWallet || signerAddress !== pairedWallet) {
        setError('Il wallet selezionato non è quello associato al tuo account.');
        return;
      }
      const positionCode = side === 'yes' ? 0 : 1;
      const receipt = await web3Service.stake(market.contractAddress, signer, positionCode, String(numAmt));
      setConfirmedTx(receipt?.hash || '0x');
      if (onStakeSuccess) onStakeSuccess();
    } catch (err) {
      setError(formatAppError(err, 'Transazione di puntata non riuscita.'));
    } finally {
      setIsPending(false);
    }
  };

  if (!isOpen) {
    return (
      <Card className="sticky top-[136px] p-[18px]">
        <h3 className="font-display font-bold text-[17px] tracking-tight text-primary mb-1.5">
          Puntate chiuse
        </h3>
        <p className="text-[13px] text-ink-3 leading-relaxed mb-4">
          {market.state === MARKET_STATES.PENDING
            ? `La prova è in corso (${formatDate(market.trialStart)} → ${formatDate(market.trialEnd)}). Le puntate sono chiuse.`
            : market.state === MARKET_STATES.RESOLVED
            ? `Mercato risolto (${market.winningOutcome === MARKET_OUTCOMES.IN_FAVOR ? 'Sì' : 'No'}).`
            : 'Questo mercato è stato annullato.'}
        </p>
        <Button variant="primary" disabled className="w-full">
          {market.state === MARKET_STATES.CANCELLED ? 'Mercato annullato' : 'Puntate chiuse'}
        </Button>
      </Card>
    );
  }

  return (
    <Card className="sticky top-[136px]">
      <div className="grid grid-cols-3 border-b border-line bg-surface-subtle">
        {[
          [1, 'Scegli esito'],
          [2, 'Importo'],
          [3, 'Conferma'],
        ].map(([n, label]) => {
          const active = step === n;
          const done = step > n || (n === 3 && !!confirmedTx);
          return (
            <div
              key={n}
              className={`flex items-center justify-center gap-1.5 py-3 px-1.5 text-xs font-semibold border-b-2 -mb-px transition-colors ${
                active
                  ? 'text-brand-500 bg-surface border-brand-500'
                  : done
                  ? 'text-favor border-transparent'
                  : 'text-ink-3 border-transparent'
              }`}
            >
              <span
                className={`w-[19px] h-[19px] rounded-full font-mono text-[10.5px] font-bold inline-flex items-center justify-center border ${
                  active
                    ? 'bg-brand-500 border-brand-500 text-surface'
                    : done
                    ? 'bg-favor border-favor text-surface'
                    : 'bg-canvas border-line text-ink-3'
                }`}
              >
                {done ? <CheckIcon className="w-2.5 h-2.5" /> : n}
              </span>
              <span>{label}</span>
            </div>
          );
        })}
      </div>

      <div className="p-[18px] animate-[stepSlide_0.24s_var(--ease-out)]">
        {error && (
          <Alert variant="error" className="mb-3.5">
            {error}
          </Alert>
        )}

        {(isCreator || isOracle) && (
          <Alert variant="warning" className="mb-3.5">
            {isCreator
              ? 'Il creatore del mercato non può effettuare puntate.'
              : 'I membri del comitato Oracle non possono partecipare alle puntate.'}
          </Alert>
        )}

        {step === 1 && (
          <div>
            <div className="text-[13px] font-semibold text-ink-2 mb-2.5">
              Seleziona l&apos;esito previsto
            </div>
            <div className="grid grid-cols-2 gap-2.5 mb-4">
              <button
                type="button"
                onClick={() => setSide('yes')}
                className={`flex flex-col gap-1.5 p-3.5 border border-b-2 rounded-control text-left transition-all ${
                  side === 'yes'
                    ? 'border-favor bg-favor-light'
                    : 'border-line bg-surface hover:border-line-strong hover:bg-canvas'
                }`}
              >
                <div className="flex items-center justify-between font-bold text-[14.5px] text-favor">
                  <span>Sì</span>
                  <CheckCircleIcon className="w-4 h-4" />
                </div>
                <div className="font-display text-2xl font-bold tracking-tight text-ink leading-none">
                  {pctYes}%
                </div>
                <div className="font-mono text-xs font-semibold text-ink-2">Quota {multYes}</div>
              </button>

              <button
                type="button"
                onClick={() => setSide('no')}
                className={`flex flex-col gap-1.5 p-3.5 border border-b-2 rounded-control text-left transition-all ${
                  side === 'no'
                    ? 'border-against bg-against-light'
                    : 'border-line bg-surface hover:border-line-strong hover:bg-canvas'
                }`}
              >
                <div className="flex items-center justify-between font-bold text-[14.5px] text-against">
                  <span>No</span>
                  <CheckCircleIcon className="w-4 h-4" />
                </div>
                <div className="font-display text-2xl font-bold tracking-tight text-ink leading-none">
                  {100 - pctYes}%
                </div>
                <div className="font-mono text-xs font-semibold text-ink-2">Quota {multNo}</div>
              </button>
            </div>

            <div className="border-t border-line pt-2.5 space-y-1 text-[13.5px] text-ink-2 mb-4">
              <div className="flex justify-between">
                <span>Pool scelto ({side === 'yes' ? 'Sì' : 'No'})</span>
                <b className="font-mono text-ink">{winPool.toFixed(2)} ETH</b>
              </div>
              <div className="flex justify-between">
                <span>Moltiplicatore implicito</span>
                <b className="font-mono text-ink">{side === 'yes' ? multYes : multNo}</b>
              </div>
            </div>

            <Button
              variant="accent"
              className="w-full"
              icon={ArrowRightIcon}
              disabled={isCreator || isOracle}
              onClick={() => setStep(2)}
            >
              Continua
            </Button>
          </div>
        )}

        {step === 2 && (
          <div>
            <div className="flex justify-between items-center text-[13px] font-semibold text-ink-2 mb-2">
              <span>
                Importo puntata (<b className={side === 'yes' ? 'text-favor' : 'text-against'}>{side === 'yes' ? 'Sì' : 'No'}</b>)
              </span>
            </div>

            <div className="flex items-center border border-line border-b-2 rounded-control h-11 px-3 gap-2 bg-canvas focus-within:border-brand-500 focus-within:bg-surface">
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                inputMode="decimal"
                className="flex-1 bg-transparent font-mono font-bold text-base min-w-0 text-ink focus:outline-none"
              />
              <span className="font-mono text-ink-3 font-bold text-[13px]">ETH</span>
            </div>

            <div className="grid grid-cols-4 gap-2 my-3">
              {['0.05', '0.10', '0.50', '1.00'].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmount(val)}
                  className="h-[34px] border border-line border-b-2 rounded-control font-mono text-xs font-semibold text-ink-2 bg-surface hover:border-brand-500 hover:bg-brand-50 hover:text-brand-500 transition-colors"
                >
                  {val}
                </button>
              ))}
            </div>

            <div className="border-t border-line pt-2.5 space-y-1 text-[13.5px] text-ink-2 mb-4">
              <div className="flex justify-between">
                <span>Moltiplicatore attuale</span>
                <b className="font-mono text-ink">{side === 'yes' ? multYes : multNo}</b>
              </div>
              <div className="flex justify-between">
                <span>Vincita stimata</span>
                <b className="font-mono text-favor">{estPayout > 0 ? `${estPayout.toFixed(3)} ETH` : '—'}</b>
              </div>
              <div className="flex justify-between">
                <span>Profitto netto stimato</span>
                <b className="font-mono text-ink">{netProfit > 0 ? `+${netProfit.toFixed(3)} ETH` : '—'}</b>
              </div>
            </div>

            <div className="grid grid-cols-[auto_1fr] gap-2.5">
              <Button variant="secondary" icon={ArrowLeftIcon} onClick={() => setStep(1)}>
                Indietro
              </Button>
              <Button
                variant="accent"
                icon={ArrowRightIcon}
                disabled={numAmt <= 0}
                onClick={() => setStep(3)}
              >
                Rivedi puntata
              </Button>
            </div>
          </div>
        )}

        {step === 3 && !confirmedTx && (
          <div>
            <div className="border border-line rounded-control bg-canvas px-3.5 divide-y divide-line mb-4 text-[13.5px]">
              <div className="flex justify-between py-2.5 text-ink-2">
                <span>Esito scelto</span>
                <b className={side === 'yes' ? 'text-favor' : 'text-against'}>
                  {side === 'yes' ? 'Sì · A favore' : 'No · Contro'}
                </b>
              </div>
              <div className="flex justify-between py-2.5 text-ink-2">
                <span>Importo</span>
                <b className="font-mono text-ink">{numAmt.toFixed(3)} ETH</b>
              </div>
              <div className="flex justify-between py-2.5 text-ink-2">
                <span>Vincita stimata</span>
                <b className="font-mono text-favor">{estPayout.toFixed(3)} ETH</b>
              </div>
              <div className="flex justify-between py-2.5 text-ink-2">
                <span>Rete</span>
                <b className="text-ink">Localhost</b>
              </div>
            </div>

            {!isAuthenticated || !pairedWallet ? (
              <div className="space-y-2.5">
                <Alert variant="warning">
                  {!isAuthenticated
                    ? 'Accedi al tuo account per puntare.'
                    : 'Associa un wallet al tuo account per puntare.'}
                </Alert>
                <Button variant="secondary" className="w-full" icon={ArrowLeftIcon} onClick={() => setStep(2)}>
                  Indietro
                </Button>
              </div>
            ) : !isConnected ? (
              <div className="space-y-2.5">
                <Button variant="primary" className="w-full" icon={WalletIcon} onClick={() => connectWallet().catch(() => {})}>
                  Collega Wallet per firmare
                </Button>
                <Button variant="secondary" className="w-full" icon={ArrowLeftIcon} onClick={() => setStep(2)}>
                  Indietro
                </Button>
              </div>
            ) : !isCorrectNetwork ? (
              <div className="space-y-2.5">
                <Button variant="danger" className="w-full" onClick={() => switchNetwork()}>
                  Cambia Rete Wallet
                </Button>
                <Button variant="secondary" className="w-full" icon={ArrowLeftIcon} onClick={() => setStep(2)}>
                  Indietro
                </Button>
              </div>
            ) : !isPairedWallet ? (
              <div className="space-y-2.5">
                <Alert variant="warning">
                  Il wallet selezionato ({formatEthAddress(account || '')}) non è quello associato al tuo account (
                  {formatEthAddress(user.walletAddress)}). Seleziona l'account corretto nel wallet.
                </Alert>
                <Button variant="secondary" className="w-full" icon={ArrowLeftIcon} onClick={() => setStep(2)}>
                  Indietro
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-[auto_1fr] gap-2.5">
                <Button variant="secondary" icon={ArrowLeftIcon} onClick={() => setStep(2)}>
                  Indietro
                </Button>
                <Button
                  variant="accent"
                  icon={ShieldIcon}
                  isLoading={isPending}
                  onClick={handleConfirmStake}
                >
                  Firma nel wallet
                </Button>
              </div>
            )}
          </div>
        )}

        {step === 3 && confirmedTx && (
          <div className="text-center py-2 space-y-3">
            <div className="w-12 h-12 rounded-full bg-favor-light border-2 border-favor text-favor flex items-center justify-center mx-auto">
              <CheckIcon className="w-6 h-6" />
            </div>
            <div className="font-display text-lg font-bold text-primary">Puntata registrata</div>
            <p className="text-xs text-ink-3">
              <b className="font-mono text-ink">{numAmt.toFixed(3)} ETH</b> su{' '}
              <b className={side === 'yes' ? 'text-favor' : 'text-against'}>
                {side === 'yes' ? 'Sì' : 'No'}
              </b>
              <br />
              Tx: <span className="font-mono">{confirmedTx.slice(0, 16)}…</span>
            </p>
            <Button
              variant="primary"
              className="w-full"
              onClick={() => {
                setConfirmedTx(null);
                setStep(1);
              }}
            >
              Nuova puntata
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
