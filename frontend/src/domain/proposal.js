// Pure domain helpers for proposal metadata hashing and schedule validation.

import { keccak256, toUtf8Bytes } from 'ethers';

export const ZERO_BYTES32 =
  '0x0000000000000000000000000000000000000000000000000000000000000000';

/**
 * Computes the canonical Keccak-256 metadata hash stored on-chain in `CampusMarket`.
 * Matches `backend/src/domain/proposal.js` and the QA1 integrity check.
 * @param {{ title: string, description: string, targetThreshold: number|string }} proposal
 * @returns {string} 0x-prefixed bytes32 hex digest
 */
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

/**
 * Validates the chronological ordering of a proposal schedule:
 * `now < deadline <= trialStart < trialEnd < resolutionDeadline`.
 * @param {{ deadline: string, trialStart: string, trialEnd: string, resolutionDeadline: string }} dates
 * @param {number} [now]
 * @returns {{ valid: true, timestamps: { deadlineTs: number, startTs: number, endTs: number, resTs: number } } | { valid: false, error: string }}
 */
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
