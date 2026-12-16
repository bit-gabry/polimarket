// Market catalog and off-chain read model service

import { apiClient } from './apiClient';

function buildEndpoint(path, params = {}, defaults = {}) {
  const merged = { ...defaults, ...params };
  const query = new URLSearchParams(merged).toString();
  return query ? `${path}?${query}` : path;
}

/**
 * Market catalog, proposal drafts, and oracle read-model API service.
 */
export const marketService = {
  /**
   * Fetches list of markets with optional filters (state, search).
   * @param {Record<string, string|number>} [params]
   * @returns {Promise<{ markets?: object[] } | object[]>}
   */
  async getMarkets(params = {}) {
    // the API pages 20 markets by default: ask for the maximum (100)
    return apiClient.get(buildEndpoint('/markets', params, { limit: 100 }));
  },

  /**
   * Fetches full market details by ID (including read model, stakes & attestations).
   * @param {string|number} id
   * @returns {Promise<{ market: object, stakes?: object[], attestations?: object[] }>}
   */
  async getMarketById(id) {
    return apiClient.get(`/markets/${id}`);
  },

  /**
   * Latest stakes on the whole platform (live ticker), newest first.
   * @param {number} [limit=20]
   * @returns {Promise<{ stakes?: object[] }>}
   */
  async getRecentActivity(limit = 20) {
    return apiClient.get(`/markets/activity?limit=${limit}`);
  },

  /**
   * Creates an off-chain market draft proposal (for Student Representatives).
   * @param {object} draftData
   * @returns {Promise<{ draft: object }>}
   */
  async createMarketDraft(draftData) {
    return apiClient.post('/markets', draftData);
  },

  /**
   * Discards a proposal whose on-chain publication failed (proposals are not kept as drafts).
   * @param {string|number} id
   * @returns {Promise<unknown>}
   */
  async deleteDraft(id) {
    return apiClient.delete(`/markets/drafts/${id}`);
  },

  /**
   * Lists the accounts registered as representatives (oracle only).
   * @returns {Promise<{ representatives?: object[] }>}
   */
  async getRepresentatives() {
    return apiClient.get('/oracle/representatives');
  },

  /**
   * Lists the markets assigned to the authenticated oracle's wallet.
   * @param {Record<string, string|number>} [params]
   * @returns {Promise<{ markets?: object[] } | object[]>}
   */
  async getOracleMarkets(params = {}) {
    return apiClient.get(buildEndpoint('/oracle/markets', params));
  },
};
