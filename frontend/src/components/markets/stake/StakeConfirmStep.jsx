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
        <div className="font-display text-lg font-bold text-primary">Bet placed</div>
        <p className="text-xs text-ink-3">
          <b className="font-mono text-ink">{numAmt.toFixed(3)} ETH</b> on{' '}
          <b className={side === 'yes' ? 'text-favor' : 'text-against'}>
            {side === 'yes' ? 'Yes' : 'No'}
          </b>
          <br />
          Tx: <span className="font-mono">{confirmedTx.slice(0, 16)}…</span>
        </p>
        <Button variant="primary" className="w-full" onClick={onReset}>
          New bet
        </Button>
      </div>
    );
  }

  return (
    <div>
      <div className="border border-line rounded-control bg-canvas px-3.5 divide-y divide-line mb-4 text-[13.5px]">
        <div className="flex justify-between py-2.5 text-ink-2">
          <span>Chosen outcome</span>
          <b className={side === 'yes' ? 'text-favor' : 'text-against'}>
            {side === 'yes' ? 'Yes, in favor' : 'No, against'}
          </b>
        </div>
        <div className="flex justify-between py-2.5 text-ink-2">
          <span>Amount</span>
          <b className="font-mono text-ink">{numAmt.toFixed(3)} ETH</b>
        </div>
        <div className="flex justify-between py-2.5 text-ink-2">
          <span>Estimated winnings</span>
          <b className="font-mono text-favor">{estPayout.toFixed(3)} ETH</b>
        </div>
        <div className="flex justify-between py-2.5 text-ink-2">
          <span>Network</span>
          <b className="text-ink">Localhost</b>
        </div>
      </div>

      {!isAuthenticated || !pairedWallet ? (
        <div className="space-y-2.5">
          <Alert variant="warning">
            {!isAuthenticated
              ? 'Sign in to your account to place bets.'
              : 'Link a wallet to your account to place bets.'}
          </Alert>
          <Button variant="secondary" className="w-full" icon={ArrowLeftIcon} onClick={onBack}>
            Back
          </Button>
        </div>
      ) : !isConnected ? (
        <div className="space-y-2.5">
          <Button variant="primary" className="w-full" icon={WalletIcon} onClick={onConnectWallet}>
            Connect Wallet to sign
          </Button>
          <Button variant="secondary" className="w-full" icon={ArrowLeftIcon} onClick={onBack}>
            Back
          </Button>
        </div>
      ) : !isCorrectNetwork ? (
        <div className="space-y-2.5">
          <Button variant="danger" className="w-full" onClick={onSwitchNetwork}>
            Switch Wallet Network
          </Button>
          <Button variant="secondary" className="w-full" icon={ArrowLeftIcon} onClick={onBack}>
            Back
          </Button>
        </div>
      ) : !isPairedWallet ? (
        <div className="space-y-2.5">
          <Alert variant="warning">
            The selected wallet ({formatEthAddress(account || '')}) is not the one linked to your account (
            {formatEthAddress(pairedWalletAddress || '')}). Select the correct account in the wallet.
          </Alert>
          <Button variant="secondary" className="w-full" icon={ArrowLeftIcon} onClick={onBack}>
            Back
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-[auto_1fr] gap-2.5">
          <Button variant="secondary" icon={ArrowLeftIcon} onClick={onBack}>
            Back
          </Button>
          <Button
            variant="accent"
            icon={ShieldIcon}
            isLoading={isPending}
            onClick={onConfirmStake}
          >
            Sign in wallet
          </Button>
        </div>
      )}
    </div>
  );
}
