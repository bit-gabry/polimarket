// Reusable API Client for PoliMarket Off-Chain REST Backend

import { API_BASE_URL } from '../config/constants';
import { formatAppError } from '../utils/errorMessages';

class ApiClient {
  constructor(baseUrl = API_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  getAuthHeader() {
    const token = localStorage.getItem('pm_auth_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  }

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

  get(endpoint, options = {}) {
    return this.request(endpoint, { ...options, method: 'GET' });
  }

  post(endpoint, body, options = {}) {
    return this.request(endpoint, {
      ...options,
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  put(endpoint, body, options = {}) {
    return this.request(endpoint, {
      ...options,
      method: 'PUT',
      body: JSON.stringify(body),
    });
  }

  delete(endpoint, options = {}) {
    return this.request(endpoint, { ...options, method: 'DELETE' });
  }
}

export const apiClient = new ApiClient();