// Authentication and SIWE service methods

import { apiClient } from './apiClient';

/**
 * Authentication, SIWE verification, and user portfolio REST facade.
 */
export const authService = {
  /**
   * Institutional email and password login.
   * @param {string} email
   * @param {string} password
   * @returns {Promise<{ token: string, user: object }>}
   */
  async login(email, password) {
    return apiClient.post('/auth/login', { email, password }, { skipAuthCleanup: true });
  },

  /**
   * Institutional registration. The backend expects snake_case fields. The
   * wallet proof makes account creation atomic: the wallet is stored on the
   * profile only if the SIWE signature matches and it is still free.
   * @param {{
   *   email: string,
   *   password: string,
   *   firstName: string,
   *   lastName: string,
   *   studentId: string,
   *   role: string,
   *   department: string,
   *   walletAddress: string,
   *   siweMessage: string,
   *   siweSignature: string
   * }} payload
   * @returns {Promise<{ token: string, user: object }>}
   */
  async register({
    email,
    password,
    firstName,
    lastName,
    studentId,
    role,
    department,
    walletAddress,
    siweMessage,
    siweSignature,
  }) {
    return apiClient.post(
      '/auth/register',
      {
        email,
        password,
        first_name: firstName,
        last_name: lastName,
        student_id: studentId,
        role,
        department,
        wallet_address: walletAddress,
        siwe_message: siweMessage,
        siwe_signature: siweSignature,
      },
      { skipAuthCleanup: true },
    );
  },

  /**
   * Fetches an ERC-4361 SIWE challenge nonce from the backend. Registration
   * must request it anonymously even if an old session is still in storage.
   * @param {{ anonymous?: boolean }} [options]
   * @returns {Promise<{ nonce: string }>}
   */
  async getNonce({ anonymous = false } = {}) {
    return apiClient.get('/auth/nonce', { skipAuth: anonymous });
  },

  /**
   * Verifies the SIWE signature. An authenticated session pairs the wallet
   * (/auth/siwe/pair), while an anonymous session uses wallet login
   * (/auth/siwe/login).
   * @param {string} message
   * @param {string} signature
   * @returns {Promise<{ token?: string, user?: object }>}
   */
  async verifySiwe(message, signature) {
    const isAuthenticated = !!localStorage.getItem('pm_auth_token');
    const endpoint = isAuthenticated ? '/auth/siwe/pair' : '/auth/siwe/login';
    // A rejected signature must not log the user out of the email session.
    return apiClient.post(endpoint, { message, signature }, { skipAuthCleanup: true });
  },

  /**
   * Fetches the authenticated user with portfolio positions.
   * @returns {Promise<{ user: object, portfolio: object[] }>}
   */
  async getProfile() {
    return apiClient.get('/users/me');
  },

  /**
   * Fetches stakes and claims of the paired wallet, newest first.
   * @returns {Promise<{ movements: object[] }>}
   */
  async getMovements() {
    return apiClient.get('/users/me/movements');
  },
};
