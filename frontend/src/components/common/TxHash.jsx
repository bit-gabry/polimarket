import React from 'react';
import { NETWORKS } from '../../config/constants';
import { formatEthAddress } from '../../utils/formatters';
import { useClipboard } from '../../hooks/useClipboard';
import { CopyIcon } from './Icons';

/** Abbreviated transaction hash: link to the block explorer (if configured) and copy button. */
export function TxHash({ hash }) {
  const { copy } = useClipboard();
  if (!hash) return <span className="text-ink-3">-</span>;

  const explorer = NETWORKS.HARDHAT.blockExplorerUrl;
  const short = formatEthAddress(hash, 8, 6);
  const handleCopy = () =>
    copy(hash, {
      successMessage: 'Hash della transazione copiato',
      errorMessage: 'Impossibile copiare l’hash',
    });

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
      <button type="button" onClick={handleCopy} title="Copia hash" aria-label="Copia hash" className="text-ink-3 hover:text-ink">
        <CopyIcon className="w-3.5 h-3.5" />
      </button>
    </span>
  );
}
