// Market catalog and off-chain read model service

import { apiClient } from './apiClient';

export const marketService = {
  // Fetches list of markets with optional filters (state, search)
  async getMarkets(params = {}) {
    // the API pages 20 markets by default: ask for the maximum (100)
    const query = new URLSearchParams({ limit: 100, ...params }).toString();
    const endpoint = query ? `/markets?${query}` : '/markets';
    return apiClient.get(endpoint);
  },

  // Fetches full market details by ID (including read model & oracle committee)
  async getMarketById(id) {
    return apiClient.get(`/markets/${id}`);
  },

  // Creates an off-chain market draft proposal (for Student Representatives)
  async createMarketDraft(draftData) {
    return apiClient.post('/markets', draftData);
  },

  // Lists the markets assigned to the authenticated oracle's wallet
  async getOracleMarkets(params = {}) {
    const query = new URLSearchParams(params).toString();
    const endpoint = query ? `/oracle/markets?${query}` : '/oracle/markets';
    return apiClient.get(endpoint);
  },
};
