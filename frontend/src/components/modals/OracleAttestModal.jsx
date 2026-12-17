import React, { useState, useEffect } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';
import { useWeb3 } from '../../contexts/Web3Context';
import { web3Service } from '../../services/web3Service';
import { formatBasisPoints } from '../../utils/formatters';
import { formatDate } from '../../utils/dateUtils';
import { CheckCircleIcon, CheckIcon, ShieldIcon } from '../common/Icons';
import { formatAppError } from '../../utils/errorMessages';

function parseMeasuredValue(raw) {
  const normalized = String(raw ?? '')
    .trim()
    .replace(/%/g, '')
    .replace(',', '.');
  if (!normalized) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

export function OracleAttestModal({ market, isOpen, onClose, onAttested }) {
  const { signer, isConnected } = useWeb3();
  const [step, setStep] = useState(1);
  const [measuredValue, setMeasuredValue] = useState('');
  const [oracleNote, setOracleNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [txHash, setTxHash] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setMeasuredValue('');
      setOracleNote('');
      setTxHash(null);
      setError(null);
    }
  }, [isOpen, market?.id]);

  if (!market) return null;

  const targetPercent = Number(market.targetThreshold || 0) / 100;
  const measuredNumber = parseMeasuredValue(measuredValue);
  const hasMeasured = measuredNumber !== null;
  const isAboveThreshold = hasMeasured && measuredNumber >= targetPercent;
  const chosenVote = hasMeasured ? isAboveThreshold : null;

  const handleSignAttestation = async () => {
    if (chosenVote === null) return;
    if (!isConnected || !signer) {
      setError('Collega il wallet del membro Oracle per firmare l’attestazione.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const receipt = await web3Service.attest(market.contractAddress, signer, chosenVote);
      setTxHash(receipt?.hash || '0x');
      setStep(2);
      if (onAttested) onAttested();
    } catch (err) {
      setError(formatAppError(err, 'Errore durante la firma dell’attestazione.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={step === 1 ? 'Valutazione esito' : 'Attestazione registrata'}
      subtitle={market.title}
    >
      <div className="mb-4 flex items-center gap-1.5 text-[11px] font-semibold">
        <span
          className={`inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 ${
            step === 1
              ? 'border-brand-500 bg-brand-50 text-brand-500'
              : 'border-favor-border bg-favor-light text-favor'
          }`}
        >
          <span className="font-mono font-bold">1</span>
          Rilevazione e giudizio
        </span>
        <span className="h-px flex-1 bg-line" />
        <span
          className={`inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 ${
            step === 2
              ? 'border-favor-border bg-favor-light text-favor'
              : 'border-line bg-canvas text-ink-3'
          }`}
        >
          <span className="font-mono font-bold">2</span>
          Firma
        </span>
      </div>

      {error && (
        <Alert variant="error" className="mb-4">
          {error}
        </Alert>
      )}

      {step === 1 && (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-control border border-line bg-canvas px-3.5 py-2.5 text-[12px] text-ink-2">
            <span>
              Periodo prova{' '}
              <b className="text-ink">
                {formatDate(market.trialStart)} → {formatDate(market.trialEnd)}
              </b>
            </span>
            <span>
              Scadenza verifica <b className="text-ink">{formatDate(market.resolutionDeadline)}</b>
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-ink-2">
                Valore ufficiale misurato
              </label>
              <input
                type="text"
                value={measuredValue}
                onChange={(e) => setMeasuredValue(e.target.value)}
                placeholder="es. 76%"
                className="w-full h-[42px] px-3.5 font-mono text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-ink-2">
                Riferimento verbale / fonte (opzionale)
              </label>
              <input
                type="text"
                value={oracleNote}
                onChange={(e) => setOracleNote(e.target.value)}
                placeholder="es. Report rilevazione presenze"
                className="w-full h-[42px] px-3.5 text-[13.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-control border border-line bg-canvas px-3.5 py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-ink-3">
                Giudizio soglia
              </span>
              <span className="font-mono text-[11.5px] font-bold text-ink-2">
                Soglia obiettivo <span className="text-ink">≥ {formatBasisPoints(market.targetThreshold)}</span>
              </span>
            </div>

            <div className="mt-2.5 grid grid-cols-2 gap-2.5 select-none">
              <div
                aria-label={`Sopra soglia: Sì${isAboveThreshold ? ' selezionato' : ''}`}
                className={`flex items-center gap-2.5 rounded-control border border-b-2 px-3 py-2.5 transition-all duration-200 ${
                  isAboveThreshold
                    ? 'border-favor bg-favor text-surface shadow-sm'
                    : 'border-favor-border bg-favor-light/50 text-favor opacity-45'
                }`}
              >
                <CheckCircleIcon className="w-5 h-5 flex-none" />
                <div className="min-w-0">
                  <div className="text-[13px] font-bold leading-tight">Sopra soglia</div>
                  <div className="text-[11px] font-semibold opacity-85">Sì</div>
                </div>
              </div>

              <div
                aria-label={`Sotto soglia: No${hasMeasured && !isAboveThreshold ? ' selezionato' : ''}`}
                className={`flex items-center gap-2.5 rounded-control border border-b-2 px-3 py-2.5 transition-all duration-200 ${
                  hasMeasured && !isAboveThreshold
                    ? 'border-against bg-against text-surface shadow-sm'
                    : 'border-against-border bg-against-light/50 text-against opacity-45'
                }`}
              >
                <CheckCircleIcon className="w-5 h-5 flex-none" />
                <div className="min-w-0">
                  <div className="text-[13px] font-bold leading-tight">Sotto soglia</div>
                  <div className="text-[11px] font-semibold opacity-85">No</div>
                </div>
              </div>
            </div>

            <p className="mt-2 text-[11.5px] text-ink-3">
              {!hasMeasured
                ? 'Inserisci il valore misurato: il giudizio si aggiorna automaticamente.'
                : isAboveThreshold
                ? `Valore misurato (${measuredValue.trim()}) sopra la soglia obiettivo: esito Sì.`
                : `Valore misurato (${measuredValue.trim()}) sotto la soglia obiettivo: esito No.`}
            </p>
          </div>

          <Button
            variant="accent"
            className="w-full"
            icon={ShieldIcon}
            disabled={!hasMeasured}
            isLoading={isSubmitting}
            onClick={handleSignAttestation}
          >
            Firma attestazione
          </Button>
        </div>
      )}

      {step === 2 && (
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
