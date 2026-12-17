import React from 'react';
import { StepBar } from '../../common/StepBar';

const STEPS = [
  [1, null, 'Scegli esito'],
  [2, null, 'Importo'],
  [3, null, 'Conferma'],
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
