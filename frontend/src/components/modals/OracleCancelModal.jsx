import React, { useState, useEffect } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';
import { useWeb3 } from '../../contexts/Web3Context';
import { web3Service } from '../../services/web3Service';
import { formatAppError } from '../../utils/errorMessages';
import { AlertTriangleIcon, CheckIcon } from '../common/Icons';

const CANCEL_QUORUM = 2;

export function OracleCancelModal({ market, isOpen, onClose, onVoted }) {
  const { signer, isConnected } = useWeb3();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [txHash, setTxHash] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setTxHash(null);
      setError(null);
    }
  }, [isOpen, market?.id]);

  if (!market) return null;

  const currentVotes = market.cancelVoteCount || 0;
  const isDone = txHash !== null;
  const quorumReached = currentVotes + 1 >= CANCEL_QUORUM;

  const handleVoteCancel = async () => {
    if (!isConnected || !signer) {
      setError('Collega il wallet del membro Oracle per firmare il voto di annullamento.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const receipt = await web3Service.voteCancel(market.contractAddress, signer);
      setTxHash(receipt?.hash || '0x');
      if (onVoted) onVoted();
    } catch (err) {
      setError(formatAppError(err, 'Errore durante la firma del voto di annullamento.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="sm" title="Annulla mercato" subtitle={market.title}>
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
            {quorumReached
              ? 'Quorum raggiunto: il mercato è stato annullato e le puntate saranno rimborsate.'
              : 'Voto registrato. Serve un’altra firma per raggiungere il quorum 2 su 3.'}
            <br />
            <span className="font-mono text-xs text-ink-3">{txHash.slice(0, 22)}…</span>
          </p>
          <Button variant="primary" className="w-full" onClick={onClose}>
            Chiudi
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-control border border-warn-border bg-warn-light px-3.5 py-3 text-[12.5px] leading-relaxed text-warn">
            <div className="mb-1 flex items-center gap-2 font-mono text-[10.5px] font-bold uppercase tracking-wider">
              <AlertTriangleIcon className="w-4 h-4" />
              Quorum 2 su 3
            </div>
            Il mercato viene annullato quando almeno 2 dei 3 oracoli votano per
            l’annullamento. Tutte le puntate vengono rimborsate.
          </div>

          <div className="rounded-control border border-line bg-canvas px-3.5 py-3">
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="font-semibold text-ink-2">Voti per l’annullamento</span>
              <span className="font-mono font-bold text-ink">
                {currentVotes}/{CANCEL_QUORUM}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-1">
              {Array.from({ length: CANCEL_QUORUM }, (_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 flex-1 rounded-pill transition-all ${
                    idx < currentVotes ? 'bg-against' : 'bg-surface-subtle'
                  }`}
                />
              ))}
            </div>
          </div>

          <Button
            variant="danger"
            className="w-full"
            isLoading={isSubmitting}
            onClick={handleVoteCancel}
          >
            Firma voto annullamento
          </Button>
        </div>
      )}
    </Modal>
  );
}
