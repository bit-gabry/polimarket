// Metadata hash of a proposal: the bytes32 the representative passes to
// MarketFactory.createMarket and that the ingestion engine uses to link the
// deployed market to its draft. The frontend recomputes it with the same rule
// to check that the stored text was not changed after deployment (QA1).
import { keccak256, toUtf8Bytes } from 'ethers';

/**
 * Keccak-256 of the canonical JSON {title, description, target_threshold},
 * with trimmed texts and the threshold as a number (basis points).
 * @param {{ title: string, description: string, targetThreshold: number | string }} proposal
 * @returns {string} 0x-prefixed lowercase hex
 */
export function proposalMetadataHash({ title, description, targetThreshold }) {
  const canonical = JSON.stringify({
    title: title.trim(),
    description: description.trim(),
    target_threshold: Number(targetThreshold),
  });
  return keccak256(toUtf8Bytes(canonical));
}
