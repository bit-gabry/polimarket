import { JOB } from './jobs.js';

/** CampusMarket.State, in declaration order. */
export const STATES = Object.freeze(['OPEN', 'PENDING', 'RESOLVED', 'CANCELLED']);

/** What each job does, and the only state in which it makes sense. */
const ACTIONS = Object.freeze({
  [JOB.CLOSE]: { requiredState: 'OPEN', method: 'closeMarket' },
  [JOB.TIMEOUT]: { requiredState: 'PENDING', method: 'cancelMarketDueToTimeout' },
});

/**
 * Builds the BullMQ processor of the Keeper worker.
 *
 * For each job it:
 *  1. reads currentState on-chain: if the market is no longer in the required
 *     state (someone already closed it, or it was resolved) the job completes
 *     without sending anything;
 *  2. simulates the call (staticCall): if the contract would revert, e.g.
 *     because block.timestamp has not reached the deadline yet, it throws and
 *     BullMQ retries with exponential backoff;
 *  3. sends the transaction and waits for its receipt.
 * If another account closes the market between steps 2 and 3, the transaction
 * reverts, the job is retried and step 1 then completes it without effects.
 *
 * @param {{ getMarket: (address: string) => object, logger?: Console }} deps
 *   getMarket returns an Ethers Contract connected to the Keeper wallet
 */
export function createProcessor({ getMarket, logger = console }) {
  return async function processKeeperJob(job) {
    const action = ACTIONS[job.name];
    if (!action) throw new Error(`Unknown keeper job: ${job.name}`);

    const { contractAddress, marketId } = job.data;
    const market = getMarket(contractAddress);

    const state = STATES[Number(await market.currentState())];
    if (state !== action.requiredState) {
      logger.info(`[keeper] ${job.name} market ${marketId}: already ${state}, nothing to do`);
      return { skipped: true, state };
    }

    await market[action.method].staticCall();
    const tx = await market[action.method]();
    const receipt = await tx.wait(1);
    if (!receipt || receipt.status !== 1) throw new Error(`Transaction ${tx.hash} failed`);

    logger.info(`[keeper] ${job.name} market ${marketId}: ${action.method}() in tx ${tx.hash}`);
    return { skipped: false, txHash: tx.hash, blockNumber: receipt.blockNumber };
  };
}
