import React, { useState, useEffect } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';
import { useWeb3 } from '../../contexts/Web3Context';
import { useAuth } from '../../contexts/AuthContext';
import { NETWORKS } from '../../config/constants';
import { formatEthAddress } from '../../utils/formatters';
import { ArrowRightIcon, CheckIcon, ShieldIcon } from '../common/Icons';

const WALLETS = [
  { code: 'RB', name: 'Rabby' },
  { code: 'MM', name: 'MetaMask' },
  { code: 'CB', name: 'Coinbase Wallet' },
];

export function WalletConnectModal({ isOpen, onClose, onSuccess }) {
  const { account, signer, isConnected, connectWallet, chainId } = useWeb3();
  const { user, signInWithEthereum } = useAuth();
  const [step, setStep] = useState(1);
  const [selectedProvider, setSelectedProvider] = useState('RB');
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setStep(isConnected ? 2 : 1);
      setError(null);
    }
  }, [isOpen, isConnected]);

  const handleSelectProvider = async (code) => {
    setSelectedProvider(code);
    setError(null);
    setIsProcessing(true);
    try {
      await connectWallet(code);
      setStep(2);
    } catch (err) {
      setError(err.message || 'Impossibile connettere il wallet.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSignSiwe = async () => {
    setError(null);
    setIsProcessing(true);
    try {
      await signInWithEthereum(account, signer);
      setStep(3);
    } catch (err) {
      const isRejected = err?.code === 4001 || err?.code === 'ACTION_REJECTED';
      setError(
        isRejected
          ? 'Firma annullata dal wallet. Puoi riprovare quando vuoi.'
          : err?.shortMessage || err?.message || 'Verifica SIWE non riuscita.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDone = () => {
    onClose();
    if (onSuccess) onSuccess();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      title={step === 1 ? 'Associa un wallet' : step === 2 ? 'Firma la verifica SIWE' : 'Wallet associato'}
      subtitle={
        step === 1
          ? `Collega un indirizzo Ethereum a ${user?.email || 'PoliMarket'}`
          : step === 2
          ? 'Conferma di controllare questo indirizzo senza costi di gas'
          : undefined
      }
    >
      <div className="grid grid-cols-3 gap-2 mb-4">
        {[
          [1, '1. Provider'],
          [2, '2. Firma SIWE'],
          [3, '3. Conferma'],
        ].map(([n, label]) => (
          <div
            key={n}
            className={`py-2 px-2 rounded-control border text-xs font-semibold text-center ${
              step === n
                ? 'border-brand-500 bg-brand-50 text-brand-500'
                : step > n
                ? 'border-favor-border bg-favor-light text-favor'
                : 'border-line bg-canvas text-ink-3'
            }`}
          >
            {label}
          </div>
        ))}
      </div>

      {error && (
        <Alert variant="error" className="mb-4">
          {error}
        </Alert>
      )}

      {step === 1 && (
        <div className="space-y-2.5">
          {WALLETS.map((w) => (
            <button
              key={w.code}
              type="button"
              disabled={isProcessing}
              onClick={() => handleSelectProvider(w.code)}
              className={`flex items-center justify-between gap-3 w-full border border-b-2 px-3.5 py-3 rounded-control text-sm font-semibold text-left transition-all hover:border-primary hover:bg-primary-soft hover:translate-x-0.5 ${
                selectedProvider === w.code ? 'border-brand-500 bg-brand-50' : 'border-line bg-surface'
              }`}
            >
              <span className="flex items-center gap-3">
                <span
                  className={`w-8 h-8 rounded-sub font-mono font-bold text-xs flex items-center justify-center text-surface ${
                    selectedProvider === w.code ? 'bg-brand-500' : 'bg-primary'
                  }`}
                >
                  {w.code}
                </span>
                {w.name}
              </span>
              <ArrowRightIcon className="w-4 h-4 text-ink-3" />
            </button>
          ))}
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="bg-canvas border border-line rounded-control p-3 font-mono text-xs text-ink-2 whitespace-pre-wrap break-all leading-relaxed">
            {`${window.location.host} richiede la firma:\n\naccount: ${user?.email || 'Utente'}\nwallet: ${account || 'Non connesso'}\nchainId: ${chainId || NETWORKS.HARDHAT.chainId}`}
          </div>
          <Button
            variant="accent"
            className="w-full"
            icon={ShieldIcon}
            isLoading={isProcessing}
            onClick={handleSignSiwe}
          >
            Firma nel wallet
          </Button>
          <Button variant="secondary" className="w-full" onClick={() => setStep(1)}>
            Cambia provider
          </Button>
        </div>
      )}

      {step === 3 && (
        <div className="text-center space-y-4 py-2">
          <div className="w-12 h-12 rounded-full bg-favor-light border-2 border-favor text-favor flex items-center justify-center mx-auto">
            <CheckIcon className="w-6 h-6" />
          </div>
          <p className="text-sm text-ink-2">
            <span className="font-mono font-bold text-ink">{formatEthAddress(account)}</span> è collegato al tuo profilo.
          </p>
          <Button variant="primary" className="w-full" onClick={handleDone}>
            Continua
          </Button>
        </div>
      )}
    </Modal>
  );
}