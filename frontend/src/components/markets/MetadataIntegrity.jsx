import React, { useEffect, useState } from 'react';
import { Contract, JsonRpcProvider, keccak256, toUtf8Bytes } from 'ethers';
import { configService } from '../../services/configService';

// QA1: the text shown by the backend must hash to the metadataHash stored in
// the contract, otherwise someone changed the proposal after its deployment.
// The hash is recomputed in the browser and compared with a direct chain read.
export function proposalHash({ title, description, targetThreshold }) {
  return keccak256(
    toUtf8Bytes(
      JSON.stringify({
        title: String(title ?? '').trim(),
        description: String(description ?? '').trim(),
        target_threshold: Number(targetThreshold),
      })
    )
  );
}

const ABI = ['function metadataHash() view returns (bytes32)'];

export function MetadataIntegrity({ market }) {
  const [status, setStatus] = useState({ state: 'checking' });

  useEffect(() => {
    let cancelled = false;
    async function verify() {
      try {
        const { rpcUrl } = await configService.get();
        const provider = new JsonRpcProvider(rpcUrl);
        const onChain = await new Contract(market.contractAddress, ABI, provider).metadataHash();
        provider.destroy();
        const local = proposalHash(market);
        if (!cancelled) setStatus({ state: local === onChain ? 'ok' : 'mismatch', onChain, local });
      } catch (err) {
        if (!cancelled) setStatus({ state: 'error', message: err.shortMessage || err.message });
      }
    }
    if (market?.contractAddress) verify();
    return () => {
      cancelled = true;
    };
  }, [market?.contractAddress, market?.title, market?.description, market?.targetThreshold]);

  if (status.state === 'checking') return <span className="text-ink-3">Verifica in corso…</span>;
  if (status.state === 'error') {
    return <span className="text-ink-3">Nodo non raggiungibile: verifica non eseguita ({status.message})</span>;
  }
  if (status.state === 'ok') {
    return (
      <span className="text-favor font-semibold" title={status.onChain}>
        ✓ Testo identico a quello registrato on-chain
      </span>
    );
  }
  return (
    <span className="text-against font-semibold" title={`on-chain ${status.onChain}\nricalcolato ${status.local}`}>
      ✗ Il testo non corrisponde all’hash on-chain: la proposta è stata modificata
    </span>
  );
}
