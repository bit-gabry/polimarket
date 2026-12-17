import React from 'react';
import { CAT_LABEL } from '../../config/categories';
import { formatLocalDateTime } from '../../utils/dateUtils';
import { Button } from '../common/Button';
import { ArrowLeftIcon, ShieldIcon } from '../common/Icons';

export function ReviewPublishStep({
  title,
  category,
  metric,
  thresholdPct,
  deadline,
  trialStart,
  trialEnd,
  computedHash,
  account,
  isSubmitting,
  onBack,
  onPublish,
}) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-[19px] font-bold text-primary">
          4. Review and on-chain signature
        </h2>
        <p className="text-[13.5px] text-ink-2 mt-1">
          Check all parameters before saving and publishing the market.
        </p>
      </div>

      <div className="border border-line rounded-control bg-canvas px-4 divide-y divide-line text-[13.5px]">
        <div className="flex justify-between py-2.5 text-ink-2">
          <span>Title</span>
          <b className="text-ink text-right max-w-[300px]">{title}</b>
        </div>
        <div className="flex justify-between py-2.5 text-ink-2">
          <span>Category</span>
          <b className="text-ink">{CAT_LABEL[category]}</b>
        </div>
        <div className="flex justify-between py-2.5 text-ink-2">
          <span>Metric &amp; Threshold</span>
          <b className="text-ink text-right">{metric} (≥ {thresholdPct}%)</b>
        </div>
        <div className="flex justify-between py-2.5 text-ink-2">
          <span>Betting deadline</span>
          <b className="font-mono text-ink">{formatLocalDateTime(deadline)}</b>
        </div>
        <div className="flex justify-between py-2.5 text-ink-2">
          <span>Trial window</span>
          <b className="font-mono text-ink">
            {formatLocalDateTime(trialStart)} → {formatLocalDateTime(trialEnd)}
          </b>
        </div>
        <div className="flex justify-between py-2.5 text-ink-2">
          <span>Metadata hash</span>
          <b className="font-mono text-ink text-xs bg-surface border border-line rounded-control px-2 py-0.5">
            {computedHash.slice(0, 16)}…
          </b>
        </div>
      </div>

      <p className="text-xs text-ink-3">
        {account
          ? `Publishing asks the wallet ${account.slice(0, 6)}…${account.slice(-4)} to sign createMarket().`
          : 'Connect the representative wallet (enabled on-chain) to sign the publication.'}
      </p>

      <div className="flex items-center justify-between pt-4 border-t border-line">
        <Button variant="secondary" icon={ArrowLeftIcon} onClick={onBack}>
          Back
        </Button>
        <Button variant="accent" icon={ShieldIcon} isLoading={isSubmitting} onClick={onPublish}>
          Sign and publish proposal
        </Button>
      </div>
    </div>
  );
}
