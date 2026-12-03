// Authentication and SIWE service methods

import { apiClient } from './apiClient';

export const authService = {
  // Institutional email and password login
  async login(email, password) {
    return apiClient.post('/auth/login', { email, password });
  },

  // Institutional registration simulation
  async register({ email, password, firstName, lastName, studentId, role = 'STUDENT' }) {
    return apiClient.post('/auth/register', {
      email,
      password,
      firstName,
      lastName,
      studentId,
      role,
    });
  },

  // Fetches an ERC-4361 SIWE challenge nonce from the backend
  async getNonce() {
    return apiClient.get('/auth/nonce');
  },

  // Sends the SIWE signed message to the backend for cryptographic verification
  async verifySiwe(message, signature) {
    return apiClient.post('/auth/siwe/verify', { message, signature });
  },

  // Fetches authenticated user profile and paired wallet info
  async getProfile() {
    return apiClient.get('/profile');
  },
};
