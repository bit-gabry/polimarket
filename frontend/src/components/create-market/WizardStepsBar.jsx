import React from 'react';
import { StepBar } from '../common/StepBar';

const WIZARD_STEPS = [
  [1, 'Step 1', 'Proposal'],
  [2, 'Step 2', 'Metric & Threshold'],
  [3, 'Step 3', 'Schedule'],
  [4, 'Step 4', 'Review & Sign'],
];

export function WizardStepsBar({ step, onSelectStep }) {
  return <StepBar steps={WIZARD_STEPS} step={step} onSelectStep={onSelectStep} className="mb-5" />;
}
