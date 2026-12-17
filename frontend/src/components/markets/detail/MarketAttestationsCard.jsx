import React from 'react';
import { formatEthAddress } from '../../../utils/formatters';
import { formatDate } from '../../../utils/dateUtils';
import { Card } from '../../common/Card';
import { Badge } from '../../common/Badge';
import { TxHash } from '../../common/TxHash';
import { ShieldIcon } from '../../common/Icons';

const REQUIRED_VOTES = 2;

export function MarketAttestationsCard({ market, attestations }) {
  const committeeSize = Math.max(
    REQUIRED_VOTES,
    Array.isArray(market.oracles) && market.oracles.length > 0 ? market.oracles.length : 3
  );
  const votesCount = attestations.length;
  const quorumReached = votesCount >= REQUIRED_VOTES;
  const progress = Math.min(100, Math.round((Math.min(votesCount, committeeSize) / committeeSize) * 100));

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-primary-border bg-primary-soft px-[18px] py-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-primary text-surface shadow-sm">
            <ShieldIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-primary">
              Oracle Committee
            </div>
            <h3 className="mt-1 font-display text-[20px] font-bold leading-tight tracking-tight text-primary">
              Outcome verification
            </h3>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-[18px]">
        <div className="rounded-control border border-line bg-canvas px-3 py-2.5">
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <span className="font-semibold text-ink-2">Attestations collected</span>
            <span className="font-mono font-bold text-ink">
              {votesCount}/{committeeSize}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-pill border border-line bg-surface-subtle">
            <div
              className={`h-full rounded-pill transition-all ${quorumReached ? 'bg-favor' : 'bg-brand-500'}`}
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-ink-3">
            <span>Required quorum: {REQUIRED_VOTES} of {committeeSize}</span>
            <span>Deadline {formatDate(market.resolutionDeadline)}</span>
          </div>
        </div>

        {attestations.length === 0 ? (
          <p className="rounded-control border border-dashed border-line bg-canvas px-3 py-4 text-center text-[12.5px] text-ink-3">
            No attestations recorded so far.
          </p>
        ) : (
          <div>
            <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-ink-3">
              Individual attestations
            </div>
            <div className="mt-2 divide-y divide-line overflow-hidden rounded-control border border-line bg-canvas">
              {attestations.map((att, idx) => {
                const oracleIndex = Array.isArray(market.oracles)
                  ? market.oracles.findIndex(
                      (oracle) =>
                        String(oracle).toLowerCase() === String(att.oracleAddress || '').toLowerCase()
                    )
                  : -1;
                const oracleLabel = oracleIndex >= 0 ? `Oracle ${oracleIndex + 1}` : 'Oracle';

                return (
                  <div key={att.txHash || idx} className="px-3 py-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-[11.5px] font-bold text-ink">
                          {oracleLabel}
                        </div>
                        <div
                          className="font-mono text-[11px] text-ink-3"
                          title={att.oracleAddress}
                        >
                          {formatEthAddress(att.oracleAddress)}
                        </div>
                      </div>
                      <Badge variant={att.isAboveThreshold ? 'resolved' : 'resolved-no'}>
                        {att.isAboveThreshold ? 'Above threshold' : 'Below threshold'}
                      </Badge>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-ink-3">{formatDate(att.blockTime)}</span>
                      <TxHash hash={att.txHash} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}
