// Reusable API Client for PoliMarket Off-Chain REST Backend

import { API_BASE_URL } from '../config/constants';
import { formatAppError } from '../utils/errorMessages';

/**
 * Reusable HTTP client for the PoliMarket off-chain REST backend.
 * Injects the Bearer JWT from `localStorage` and normalizes API errors via `formatAppError`.
 */
class ApiClient {
  /** @param {string} [baseUrl] */
  constructor(baseUrl = API_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  /** @returns {{ Authorization?: string }} */
  getAuthHeader() {
    const token = localStorage.getItem('pm_auth_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

  /**
   * Executes an HTTP request against the REST backend.
   * @template T
   * @param {string} endpoint
   * @param {RequestInit & { skipAuthCleanup?: boolean, skipAuth?: boolean }} [options]
   * @returns {Promise<T>}
   */
  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    const { skipAuthCleanup = false, skipAuth = false, ...requestOptions } = options;

    const config = {
      ...requestOptions,
      headers: {
        'Content-Type': 'application/json',
        ...(skipAuth ? {} : this.getAuthHeader()),
        ...requestOptions.headers,
      },
    };

    try {
      const response = await fetch(url, config);

      // A 401 usually means the session expired, but auth endpoints also
      // answer 401 for invalid credentials/signatures: do not destroy a valid
      // session in that case.
      if (response.status === 401 && !skipAuthCleanup) {
        localStorage.removeItem('pm_auth_token');
        window.dispatchEvent(new Event('auth:unauthorized'));
      }

      const contentType = response.headers.get('content-type');
      let data = null;
      if (contentType && contentType.includes('application/json')) {
        data = await response.json();
      } else {
        data = await response.text();
      }

      if (!response.ok) {
        const error = new Error(
          formatAppError({ status: response.status, data }, `Richiesta non riuscita (${response.status}).`)
        );
        error.status = response.status;
        error.data = data;
        throw error;
      }

      return data;
    } catch (err) {
      console.error(`API Error on ${url}:`, err);
      throw err;
    }
  }

  /**
   * @template T
   * @param {string} endpoint
   * @param {RequestInit & { skipAuthCleanup?: boolean, skipAuth?: boolean }} [options]
   * @returns {Promise<T>}
   */
  get(endpoint, options = {}) {
    return this.request(endpoint, { ...options, method: 'GET' });
  }

  /**
   * @template T
   * @param {string} endpoint
   * @param {unknown} body
   * @param {RequestInit & { skipAuthCleanup?: boolean, skipAuth?: boolean }} [options]
   * @returns {Promise<T>}
   */
  post(endpoint, body, options = {}) {
    return this.request(endpoint, {
      ...options,
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  /**
   * @template T
   * @param {string} endpoint
   * @param {unknown} body
   * @param {RequestInit & { skipAuthCleanup?: boolean, skipAuth?: boolean }} [options]
   * @returns {Promise<T>}
   */
  put(endpoint, body, options = {}) {
    return this.request(endpoint, {
      ...options,
      method: 'PUT',
      body: JSON.stringify(body),
    });
  }

  /**
   * @template T
   * @param {string} endpoint
   * @param {RequestInit & { skipAuthCleanup?: boolean, skipAuth?: boolean }} [options]
   * @returns {Promise<T>}
   */
  delete(endpoint, options = {}) {
    return this.request(endpoint, { ...options, method: 'DELETE' });
  }
}

export const apiClient = new ApiClient();