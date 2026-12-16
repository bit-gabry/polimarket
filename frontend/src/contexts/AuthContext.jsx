/**
 * Auth Context & Provider
 * Manages institutional user authentication and ERC-4361 SIWE wallet pairing.
 */

import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';
import { signSiwe } from '../utils/siwe';

const AuthContext = createContext(null);

/**
 * Provides authentication state, user portfolio, and SIWE/email session actions.
 * @param {{ children: import('react').ReactNode }} props
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [portfolio, setPortfolio] = useState([]);
  const [token, setToken] = useState(() => localStorage.getItem('pm_auth_token'));
  const [isLoading, setIsLoading] = useState(true);

  const clearSession = () => {
    setUser(null);
    setPortfolio([]);
  };

  // Sync token from localStorage on mount and check profile
  useEffect(() => {
    async function loadUserProfile() {
      if (!token) {
        setIsLoading(false);
        return;
      }

      try {
        // GET /users/me responds with { user, portfolio }
        const profile = await authService.getProfile();
        setUser(profile.user);
        setPortfolio(profile.portfolio || []);
      } catch (err) {
        console.warn('Failed to restore session profile:', err);
        setToken(null);
        localStorage.removeItem('pm_auth_token');
        clearSession();
      } finally {
        setIsLoading(false);
      }
    }

    loadUserProfile();

    const handleUnauthorized = () => {
      setToken(null);
      clearSession();
    };

    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, [token]);

  const login = async (email, password) => {
    const response = await authService.login(email, password);
    // Expected response: { token, user }
    if (response.token) {
      localStorage.setItem('pm_auth_token', response.token);
      setToken(response.token);
    }
    setUser(response.user || null);
    return response;
  };

  const register = async (userData) => {
    const response = await authService.register(userData);
    if (response.token) {
      localStorage.setItem('pm_auth_token', response.token);
      setToken(response.token);
    }
    setUser(response.user || null);
    return response;
  };

  const logout = () => {
    localStorage.removeItem('pm_auth_token');
    setToken(null);
    clearSession();
  };

  /**
   * Performs ERC-4361 Sign-In with Ethereum flow (wallet login or pairing).
   */
  const signInWithEthereum = async (account, signer) => {
    try {
      const { message, signature } = await signSiwe(account, signer);

      // Send to backend: an authenticated session pairs the wallet, otherwise
      // the wallet owner is logged in.
      const verifyResponse = await authService.verifySiwe(message, signature);

      if (verifyResponse.token) {
        localStorage.setItem('pm_auth_token', verifyResponse.token);
        setToken(verifyResponse.token);
      }
      if (verifyResponse.user) {
        setUser(verifyResponse.user);
      }

      return verifyResponse;
    } catch (err) {
      console.error('SIWE error:', err);
      throw err;
    }
  };

  const refreshProfile = async () => {
    try {
      const profile = await authService.getProfile();
      setUser(profile.user);
      setPortfolio(profile.portfolio || []);
      return profile;
    } catch (err) {
      console.error('Failed to refresh profile:', err);
    }
  };

  const value = {
    user,
    portfolio,
    token,
    role: user?.role || 'STUDENT',
    isAuthenticated: !!token && !!user,
    isWalletLinked: !!user?.walletAddress,
    isLoading,
    login,
    register,
    logout,
    signInWithEthereum,
    refreshProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Returns the active authentication context (`user`, `portfolio`, `login`, `register`, `logout`, `signInWithEthereum`, `refreshProfile`).
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
