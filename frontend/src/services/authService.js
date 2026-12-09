// Authentication and SIWE service methods

import { apiClient } from './apiClient';

export const authService = {
  // Institutional email and password login
  async login(email, password) {
    return apiClient.post('/auth/login', { email, password }, { skipAuthCleanup: true });
  },

  // Institutional registration. The backend expects snake_case fields and
  // always creates a STUDENT account (roles are assigned server-side).
  async register({ email, password, firstName, lastName, studentId }) {
    return apiClient.post('/auth/register', {
      email,
      password,
      first_name: firstName,
      last_name: lastName,
      student_id: studentId,
    });
  },

  // Fetches an ERC-4361 SIWE challenge nonce from the backend
  async getNonce() {
    return apiClient.get('/auth/nonce');
  },

  // Verifies the SIWE signature. An authenticated session pairs the wallet
  // (/auth/siwe/pair), while an anonymous session uses wallet login
  // (/auth/siwe/login).
  async verifySiwe(message, signature) {
    const isAuthenticated = !!localStorage.getItem('pm_auth_token');
    const endpoint = isAuthenticated ? '/auth/siwe/pair' : '/auth/siwe/login';
    // A rejected signature must not log the user out of the email session.
    return apiClient.post(endpoint, { message, signature }, { skipAuthCleanup: true });
  },

  // Fetches the authenticated user with portfolio and drafts
  async getProfile() {
    return apiClient.get('/users/me');
  },
};
