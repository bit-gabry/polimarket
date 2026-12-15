import React from 'react';
import { useToast } from '../../contexts/ToastContext';
import { NETWORKS } from '../../config/constants';
import { formatEthAddress } from '../../utils/formatters';
import { CopyIcon } from './Icons';

/** Abbreviated transaction hash: link to the block explorer (if configured) and copy button. */
export function TxHash({ hash }) {
  const { showToast } = useToast();
  if (!hash) return <span className="text-ink-3">—</span>;

  const explorer = NETWORKS.HARDHAT.blockExplorerUrl;
  const short = formatEthAddress(hash, 8, 6);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(hash);
      showToast('Hash della transazione copiato');
    } catch {
      showToast('Impossibile copiare l’hash');
    }
  };

  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-xs">
      {explorer ? (
        <a href={`${explorer}/tx/${hash}`} target="_blank" rel="noreferrer" className="text-brand-500 hover:underline">
          {short}
        </a>
      ) : (
        <span className="text-ink-2" title={hash}>
          {short}
        </span>
      )}
      <button type="button" onClick={copy} title="Copia hash" aria-label="Copia hash" className="text-ink-3 hover:text-ink">
        <CopyIcon className="w-3.5 h-3.5" />
      </button>
    </span>
  );
}
