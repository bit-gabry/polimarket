import React from 'react';
import { StepBar } from '../../common/StepBar';

const STEPS = [
  [1, null, 'Choose outcome'],
  [2, null, 'Amount'],
  [3, null, 'Confirm'],
];

export function StakeStepper({ step, confirmedTx }) {
  return (
    <StepBar
      steps={STEPS}
      step={step}
      isDone={(n) => step > n || (n === 3 && !!confirmedTx)}
      compact
      flush
      colsClassName="grid-cols-3"
    />
  );
}
