import React from 'react';
import { Button } from '../common/Button';
import { ArrowLeftIcon, ArrowRightIcon } from '../common/Icons';

export function ScheduleStep({
  deadline,
  onChangeDeadline,
  resolutionDeadline,
  onChangeResolutionDeadline,
  trialStart,
  onChangeTrialStart,
  trialEnd,
  onChangeTrialEnd,
  onBack,
  onNext,
}) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-[19px] font-bold text-primary">
          3. Calendario della sperimentazione
        </h2>
        <p className="text-[13.5px] text-ink-2 mt-1">
          Imposta la chiusura delle puntate e la finestra di osservazione.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Chiusura puntate</label>
          <input
            type="datetime-local"
            value={deadline}
            onChange={(e) => onChangeDeadline(e.target.value)}
            className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
          />
        </div>
        <div>
          <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Scadenza verifica Oracle</label>
          <input
            type="datetime-local"
            value={resolutionDeadline}
            onChange={(e) => onChangeResolutionDeadline(e.target.value)}
            className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Inizio prova</label>
          <input
            type="datetime-local"
            value={trialStart}
            onChange={(e) => onChangeTrialStart(e.target.value)}
            className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
          />
        </div>
        <div>
          <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Fine prova</label>
          <input
            type="datetime-local"
            value={trialEnd}
            onChange={(e) => onChangeTrialEnd(e.target.value)}
            className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
          />
        </div>
      </div>

      <div className="flex items-center justify-between pt-4 border-t border-line">
        <Button variant="secondary" icon={ArrowLeftIcon} onClick={onBack}>
          Indietro
        </Button>
        <Button variant="accent" icon={ArrowRightIcon} onClick={onNext}>
          Rivedi proposta
        </Button>
      </div>
    </div>
  );
}
