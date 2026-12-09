import React, { useState, useEffect } from 'react';
import { Modal } from '../components/common/Modal';
import { Button } from '../components/common/Button';
import { Alert } from '../components/common/Alert';
import { useWeb3 } from '../contexts/Web3Context';
import { web3Service } from '../services/web3Service';
import { formatBasisPoints } from '../utils/formatters';
import { formatDate } from '../utils/dateUtils';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  CheckIcon,
  ShieldIcon,
} from '../components/common/Icons';

export function OracleAttestModal({ market, isOpen, onClose, onAttested }) {
  const { signer, isConnected } = useWeb3();
  const [step, setStep] = useState(1);
  const [measuredValue, setMeasuredValue] = useState('');
  const [oracleNote, setOracleNote] = useState('');
  const [chosenVote, setChosenVote] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [txHash, setTxHash] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setMeasuredValue('');
      setOracleNote('');
      setChosenVote(null);
      setTxHash(null);
      setError(null);
    }
  }, [isOpen, market?.id]);

  if (!market) return null;

  const handleSignAttestation = async () => {
    if (chosenVote === null) return;
    if (!isConnected || !signer) {
      setError('Collega il wallet del membro Oracle per firmare l’attestazione.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const outcomeCode = chosenVote ? 0 : 1;
      const receipt = await web3Service.attestOutcome(market.contract_address, signer, outcomeCode);
      setTxHash(receipt?.hash || '0x');
      setStep(3);
      if (onAttested) onAttested();
    } catch (err) {
      setError(err.reason || err.message || 'Errore durante la firma dell’attestazione.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={
        step === 1
          ? 'Rilevazione dato · Fase 1'
          : step === 2
          ? 'Giudizio soglia · Fase 2'
          : 'Attestazione registrata'
      }
      subtitle={market.title}
    >
      <div className="grid grid-cols-3 gap-2 mb-4">
        {[
          [1, '1. Rilevazione dato'],
          [2, '2. Giudizio soglia'],
          [3, '3. Firma attestazione'],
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
        <div className="space-y-4">
          <div className="border border-line rounded-control bg-canvas px-4 divide-y divide-line text-[13.5px]">
            <div className="flex justify-between py-2.5 text-ink-2">
              <span>Soglia obiettivo</span>
              <b className="font-mono text-ink">≥ {formatBasisPoints(market.target_threshold)}</b>
            </div>
            <div className="flex justify-between py-2.5 text-ink-2">
              <span>Periodo prova</span>
              <b className="text-ink">
                {formatDate(market.trial_start)} → {formatDate(market.trial_end)}
              </b>
            </div>
            <div className="flex justify-between py-2.5 text-ink-2">
              <span>Scadenza verifica</span>
              <b className="text-ink">{formatDate(market.resolution_deadline)}</b>
            </div>
          </div>

          <div>
            <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">
              Valore ufficiale misurato
            </label>
            <input
              type="text"
              value={measuredValue}
              onChange={(e) => setMeasuredValue(e.target.value)}
              placeholder="es. 76%"
              className="w-full h-[43px] px-3.5 font-mono text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
            />
          </div>

          <div>
            <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">
              Riferimento verbale / fonte (opzionale)
            </label>
            <input
              type="text"
              value={oracleNote}
              onChange={(e) => setOracleNote(e.target.value)}
              placeholder="es. Report rilevazione presenze Campus Orabona"
              className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
            />
          </div>

          <Button variant="primary" className="w-full" icon={ArrowRightIcon} onClick={() => setStep(2)}>
            Continua
          </Button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="border border-line rounded-control bg-canvas px-4 divide-y divide-line text-[13.5px]">
            <div className="flex justify-between py-2.5 text-ink-2">
              <span>Dato rilevato</span>
              <b className="font-mono text-ink">{measuredValue || 'Conforme a verbale PoliBa'}</b>
            </div>
            {oracleNote && (
              <div className="flex justify-between py-2.5 text-ink-2">
                <span>Riferimento</span>
                <b className="text-ink">{oracleNote}</b>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setChosenVote(true)}
              className={`inline-flex items-center justify-center gap-2 h-11 rounded-control font-bold text-sm border border-b-2 transition-colors ${
                chosenVote === true
                  ? 'bg-favor border-favor text-surface'
                  : 'bg-favor-light border-favor-border text-favor hover:bg-favor hover:text-surface'
              }`}
            >
              <CheckCircleIcon className="w-4 h-4" />
              Sopra soglia · Sì
            </button>

            <button
              type="button"
              onClick={() => setChosenVote(false)}
              className={`inline-flex items-center justify-center gap-2 h-11 rounded-control font-bold text-sm border border-b-2 transition-colors ${
                chosenVote === false
                  ? 'bg-against border-against text-surface'
                  : 'bg-against-light border-against-border text-against hover:bg-against hover:text-surface'
              }`}
            >
              <CheckCircleIcon className="w-4 h-4" />
              Sotto soglia · No
            </button>
          </div>

          <div className="grid grid-cols-[auto_1fr] gap-2.5 pt-1">
            <Button variant="secondary" icon={ArrowLeftIcon} onClick={() => setStep(1)}>
              Indietro
            </Button>
            <Button
              variant="accent"
              icon={ShieldIcon}
              disabled={chosenVote === null}
              isLoading={isSubmitting}
              onClick={handleSignAttestation}
            >
              Firma attestazione
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="text-center space-y-4 py-2">
          <div className="w-12 h-12 rounded-full bg-favor-light border-2 border-favor text-favor flex items-center justify-center mx-auto">
            <CheckIcon className="w-6 h-6" />
          </div>
          <p className="text-sm text-ink-2">
            Valutazione <b>{chosenVote ? 'Sopra soglia (Sì)' : 'Sotto soglia (No)'}</b> registrata on-chain.
            {txHash && (
              <>
                <br />
                <span className="font-mono text-xs">{txHash.slice(0, 16)}…</span>
              </>
            )}
          </p>
          <Button variant="primary" className="w-full" onClick={onClose}>
            Chiudi
          </Button>
        </div>
      )}
    </Modal>
  );
}
