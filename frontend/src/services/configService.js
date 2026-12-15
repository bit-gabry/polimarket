// Chain id and contract addresses published by the backend (GET /config),
// read from the deployment instead of being hard-coded in the bundle.
import { apiClient } from './apiClient';

let pending = null;

export const configService = {
  /** @returns {Promise<{ chainId: number, marketFactory: string|null, parimutuelStrategy: string|null, rpcUrl: string }>} */
  get() {
    pending ??= apiClient.get('/config').catch((err) => {
      pending = null; // retry on the next call
      throw err;
    });
    return pending;
  },
};
