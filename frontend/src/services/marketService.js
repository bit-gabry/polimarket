// Market catalog and off-chain read model service

import { apiClient } from './apiClient';

function buildEndpoint(path, params = {}, defaults = {}) {
  const merged = { ...defaults, ...params };
  const query = new URLSearchParams(merged).toString();
  return query ? `${path}?${query}` : path;
}

export const marketService = {
  // Fetches list of markets with optional filters (state, search)
  async getMarkets(params = {}) {
    // the API pages 20 markets by default: ask for the maximum (100)
    return apiClient.get(buildEndpoint('/markets', params, { limit: 100 }));
  },

  // Fetches full market details by ID (including read model & oracle committee)
  async getMarketById(id) {
    return apiClient.get(`/markets/${id}`);
  },

  // Latest stakes on the whole platform (live ticker), newest first
  async getRecentActivity(limit = 20) {
    return apiClient.get(`/markets/activity?limit=${limit}`);
  },

  // Creates an off-chain market draft proposal (for Student Representatives)
  async createMarketDraft(draftData) {
    return apiClient.post('/markets', draftData);
  },

  // Discards a proposal whose on-chain publication failed (proposals are not kept as drafts)
  async deleteDraft(id) {
    return apiClient.delete(`/markets/drafts/${id}`);
  },

  // Lists the accounts registered as representatives (oracle only)
  async getRepresentatives() {
    return apiClient.get('/oracle/representatives');
  },

  // Lists the markets assigned to the authenticated oracle's wallet
  async getOracleMarkets(params = {}) {
    return apiClient.get(buildEndpoint('/oracle/markets', params));
  },
};
