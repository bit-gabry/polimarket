import React from 'react';
import { formatEthAddress } from '../../../utils/formatters';
import { Alert } from '../../common/Alert';
import { Button } from '../../common/Button';
import { ArrowLeftIcon, CheckIcon, ShieldIcon, WalletIcon } from '../../common/Icons';

export function StakeConfirmStep({
  side,
  numAmt,
  estPayout,
  confirmedTx,
  isAuthenticated,
  pairedWallet,
  pairedWalletAddress,
  isConnected,
  isCorrectNetwork,
  isPairedWallet,
  account,
  isPending,
  onConnectWallet,
  onSwitchNetwork,
  onConfirmStake,
  onBack,
  onReset,
}) {
  if (confirmedTx) {
    return (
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
        <Button variant="primary" className="w-full" onClick={onReset}>
          Nuova puntata
        </Button>
      </div>
    );
  }

  return (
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
          <Button variant="secondary" className="w-full" icon={ArrowLeftIcon} onClick={onBack}>
            Indietro
          </Button>
        </div>
      ) : !isConnected ? (
        <div className="space-y-2.5">
          <Button variant="primary" className="w-full" icon={WalletIcon} onClick={onConnectWallet}>
            Collega Wallet per firmare
          </Button>
          <Button variant="secondary" className="w-full" icon={ArrowLeftIcon} onClick={onBack}>
            Indietro
          </Button>
        </div>
      ) : !isCorrectNetwork ? (
        <div className="space-y-2.5">
          <Button variant="danger" className="w-full" onClick={onSwitchNetwork}>
            Cambia Rete Wallet
          </Button>
          <Button variant="secondary" className="w-full" icon={ArrowLeftIcon} onClick={onBack}>
            Indietro
          </Button>
        </div>
      ) : !isPairedWallet ? (
        <div className="space-y-2.5">
          <Alert variant="warning">
            Il wallet selezionato ({formatEthAddress(account || '')}) non è quello associato al tuo account (
            {formatEthAddress(pairedWalletAddress || '')}). Seleziona l&apos;account corretto nel wallet.
          </Alert>
          <Button variant="secondary" className="w-full" icon={ArrowLeftIcon} onClick={onBack}>
            Indietro
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-[auto_1fr] gap-2.5">
          <Button variant="secondary" icon={ArrowLeftIcon} onClick={onBack}>
            Indietro
          </Button>
          <Button
            variant="accent"
            icon={ShieldIcon}
            isLoading={isPending}
            onClick={onConfirmStake}
          >
            Firma nel wallet
          </Button>
        </div>
      )}
    </div>
  );
}
