import React from 'react';
import { StepBar } from '../common/StepBar';

const WIZARD_STEPS = [
  [1, 'Fase 1', 'Proposta'],
  [2, 'Fase 2', 'Metrica & Soglia'],
  [3, 'Fase 3', 'Calendario'],
  [4, 'Fase 4', 'Revisione & Firma'],
];

export function WizardStepsBar({ step, onSelectStep }) {
  return <StepBar steps={WIZARD_STEPS} step={step} onSelectStep={onSelectStep} className="mb-5" />;
}
