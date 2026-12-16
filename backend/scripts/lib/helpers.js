// Small helpers shared by the scripts that drive the local stack.

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 0x1234…abcd */
export const shortAddress = (address) => `${address.slice(0, 6)}…${address.slice(-4)}`;

/** Cuts a text to `length` characters, ending with an ellipsis. */
export const truncate = (text, length) => (text.length > length ? `${text.slice(0, length - 1)}…` : text);

/**
 * Polls fn() until it returns a truthy value, which is returned.
 * @param {string} label used in the timeout error
 * @param {() => Promise<unknown>} fn
 * @param {{ timeoutMs?: number, intervalMs?: number, timeoutMessage?: (label: string) => string }} [options]
 */
export async function waitFor(
  label,
  fn,
  { timeoutMs = 120_000, intervalMs = 2000, timeoutMessage = (l) => `Timed out waiting for: ${l}` } = {},
) {
  const start = Date.now();
  for (;;) {
    const value = await fn();
    if (value) return value;
    if (Date.now() - start > timeoutMs) throw new Error(timeoutMessage(label));
    await sleep(intervalMs);
  }
}

/**
 * Waits until the chain clock reaches `timestamp` (Unix seconds), mining a
 * block now and then: a Hardhat node without interval mining only mines on
 * transactions, so its clock would not move otherwise.
 * @param {import('ethers').JsonRpcProvider} provider
 */
export async function waitForChainTime(provider, timestamp) {
  for (;;) {
    const { timestamp: now } = await provider.getBlock('latest');
    if (now >= timestamp) return;
    await sleep(Math.min(5000, (timestamp - now) * 1000));
    await provider.send('evm_mine', []);
  }
}
