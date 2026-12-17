import React, { useState, useEffect } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';
import { useWeb3 } from '../../contexts/Web3Context';
import { web3Service } from '../../services/web3Service';
import { formatBasisPoints } from '../../utils/formatters';
import { formatDate } from '../../utils/dateUtils';
import { CheckIcon } from '../common/Icons';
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
  const [measuredValue, setMeasuredValue] = useState('');
  const [oracleNote, setOracleNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [txHash, setTxHash] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOpen) {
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
  const isDone = txHash !== null;

  const handleSignAttestation = async () => {
    if (chosenVote === null) return;
    if (!isConnected || !signer) {
      setError('Connect the Oracle member wallet to sign the attestation.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const receipt = await web3Service.attest(market.contractAddress, signer, chosenVote);
      setTxHash(receipt?.hash || '0x');
      if (onAttested) onAttested();
    } catch (err) {
      setError(formatAppError(err, 'Error while signing the attestation.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="md" title="Outcome evaluation" subtitle={market.title}>
      {error && (
        <Alert variant="error" className="mb-4">
          {error}
        </Alert>
      )}

      {isDone ? (
        <div className="space-y-4 py-2 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-favor-border bg-favor-light text-favor">
            <CheckIcon className="w-5 h-5" />
          </div>
          <p className="text-[13.5px] text-ink-2">
            Attestation <b>{chosenVote ? 'Yes' : 'No'}</b> recorded on-chain.
            <br />
            <span className="font-mono text-xs text-ink-3">{txHash.slice(0, 22)}…</span>
          </p>
          <Button variant="primary" className="w-full" onClick={onClose}>
            Close
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-ink-3">
            <span>
              Target threshold <b className="font-mono text-ink-2">≥ {formatBasisPoints(market.targetThreshold)}</b>
            </span>
            <span>
              Deadline <b className="text-ink-2">{formatDate(market.resolutionDeadline)}</b>
            </span>
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
              Measured value
            </label>
            <input
              type="text"
              value={measuredValue}
              onChange={(e) => setMeasuredValue(e.target.value)}
              placeholder="e.g. 76%"
              className="w-full h-[42px] px-3.5 font-mono text-[14.5px] bg-canvas border border-line rounded-control text-ink focus:border-brand-500 focus:bg-surface focus:outline-none transition-colors"
            />
          </div>

          <div className="space-y-1.5 select-none">
            <div className="grid grid-cols-2 gap-2.5">
              <div
                className={`flex h-[42px] items-center justify-center rounded-control border text-[13px] font-bold transition-all duration-200 ${
                  isAboveThreshold
                    ? 'border-favor bg-favor text-surface'
                    : 'border-line bg-canvas text-ink-3 opacity-55'
                }`}
              >
                Above threshold · Yes
              </div>
              <div
                className={`flex h-[42px] items-center justify-center rounded-control border text-[13px] font-bold transition-all duration-200 ${
                  hasMeasured && !isAboveThreshold
                    ? 'border-against bg-against text-surface'
                    : 'border-line bg-canvas text-ink-3 opacity-55'
                }`}
              >
                Below threshold · No
              </div>
            </div>
            <p className="text-[11.5px] text-ink-3">
              {!hasMeasured
                ? 'Enter the measured value to determine the verdict.'
                : isAboveThreshold
                ? 'The value is above the target threshold.'
                : 'The value is below the target threshold.'}
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-[12.5px] font-semibold text-ink-2">
              Notes
            </label>
            <textarea
              value={oracleNote}
              onChange={(e) => setOracleNote(e.target.value)}
              rows={5}
              placeholder="Write your notes…"
              className="w-full min-h-[124px] resize-y px-3.5 py-3 text-[13.5px] leading-relaxed bg-canvas border border-line rounded-control text-ink placeholder:text-ink-3 focus:border-brand-500 focus:bg-surface focus:outline-none transition-colors"
            />
          </div>

          <Button
            variant="primary"
            className="w-full"
            disabled={!hasMeasured}
            isLoading={isSubmitting}
            onClick={handleSignAttestation}
          >
            Sign attestation
          </Button>
        </div>
      )}
    </Modal>
  );
}
