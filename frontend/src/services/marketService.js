// Market catalog and off-chain read model service

import { apiClient } from './apiClient';

export const marketService = {
  // Fetches list of markets with optional filters (state, search, creator)
  async getMarkets(params = {}) {
    const query = new URLSearchParams(params).toString();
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

  // Fetches cached real-time odds from Redis
  async getMarketOdds(id) {
    return apiClient.get(`/markets/${id}/odds`);
  },
};
