// Pure domain helpers for proposal metadata hashing and schedule validation.

import { keccak256, toUtf8Bytes } from 'ethers';

export const ZERO_BYTES32 =
  '0x0000000000000000000000000000000000000000000000000000000000000000';

// Matches backend/src/domain/proposal.js and QA1 metadata integrity check.
export function proposalMetadataHash({ title, description, targetThreshold }) {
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

export function validateMarketSchedule(
  { deadline, trialStart, trialEnd, resolutionDeadline },
  now = Date.now()
) {
  const deadlineTs = new Date(deadline).getTime();
  const startTs = new Date(trialStart).getTime();
  const endTs = new Date(trialEnd).getTime();
  const resTs = new Date(resolutionDeadline).getTime();

  if ([deadlineTs, startTs, endTs, resTs].some(Number.isNaN)) {
    return { valid: false, error: 'Compila data e ora di tutte le scadenze.' };
  }
  if (deadlineTs <= now) {
    return { valid: false, error: 'La chiusura delle puntate deve essere nel futuro.' };
  }
  if (deadlineTs > startTs || startTs >= endTs || endTs >= resTs) {
    return {
      valid: false,
      error: 'Verifica la sequenza temporale: chiusura ≤ inizio prova < fine prova < scadenza esito.',
    };
  }

  return {
    valid: true,
    timestamps: { deadlineTs, startTs, endTs, resTs },
  };
}
