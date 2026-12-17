import React from 'react';
import { CATEGORIES, CAT_LABEL } from '../../config/categories';
import { Button } from '../common/Button';
import { SelectDropdown } from '../common/SelectDropdown';
import { ArrowRightIcon } from '../common/Icons';

export function ProposalStep({
  title,
  onChangeTitle,
  category,
  onChangeCategory,
  description,
  onChangeDescription,
  onNext,
}) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-[19px] font-bold text-primary">
          1. Define the policy proposal
        </h2>
        <p className="text-[13.5px] text-ink-2 mt-1">
          Formulate a clear question verifiable at the end of the trial at the Polytechnic of Bari.
        </p>
      </div>

      <div>
        <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Proposal title</label>
        <input
          type="text"
          value={title}
          onChange={(e) => onChangeTitle(e.target.value)}
          placeholder="e.g. Open ArCoD drawing rooms on session weekends"
          className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
        />
      </div>

      <div>
        <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Category</label>
        <SelectDropdown
          value={category}
          onChange={onChangeCategory}
          options={CATEGORIES.filter((c) => c !== 'tutti').map((c) => [c, CAT_LABEL[c]])}
          ariaLabel="Category"
          triggerClassName="w-full h-[43px] px-3 text-[14px] font-semibold bg-canvas border border-line border-b-2 rounded-control text-ink hover:border-line-strong hover:bg-surface-subtle focus:outline-none focus:border-brand-500 focus:bg-surface"
        />
      </div>

      <div>
        <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">
          PoliBa official data source and description
        </label>
        <textarea
          rows={4}
          value={description}
          onChange={(e) => onChangeDescription(e.target.value)}
          placeholder="Specify how the campus trial will be conducted and which official source will certify the result."
          className="w-full p-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface resize-y"
        />
      </div>

      <div className="flex items-center justify-end pt-4 border-t border-line">
        <Button variant="accent" icon={ArrowRightIcon} onClick={onNext}>
          Continue
        </Button>
      </div>
    </div>
  );
}
