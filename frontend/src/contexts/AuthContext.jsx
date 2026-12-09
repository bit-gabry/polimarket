/**
 * Auth Context & Provider
 * Manages institutional user authentication and ERC-4361 SIWE wallet pairing.
 */

import React, { createContext, useContext, useState, useEffect } from 'react';
import { getAddress } from 'ethers';
import { authService } from '../services/authService';
import { DEFAULT_CHAIN_ID } from '../config/constants';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [portfolio, setPortfolio] = useState([]);
  const [drafts, setDrafts] = useState([]);
  const [token, setToken] = useState(() => localStorage.getItem('pm_auth_token'));
  const [isLoading, setIsLoading] = useState(true);

  const clearSession = () => {
    setUser(null);
    setPortfolio([]);
    setDrafts([]);
  };

  // Sync token from localStorage on mount and check profile
  useEffect(() => {
    async function loadUserProfile() {
      if (!token) {
        setIsLoading(false);
        return;
      }

      try {
        // GET /users/me responds with { user, portfolio, drafts }
        const profile = await authService.getProfile();
        setUser(profile.user);
        setPortfolio(profile.portfolio || []);
        setDrafts(profile.drafts || []);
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
    setIsLoading(true);
    try {
      const response = await authService.login(email, password);
      // Expected response: { token, user }
      if (response.token) {
        localStorage.setItem('pm_auth_token', response.token);
        setToken(response.token);
      }
      setUser(response.user || null);
      return response;
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (userData) => {
    setIsLoading(true);
    try {
      const response = await authService.register(userData);
      if (response.token) {
        localStorage.setItem('pm_auth_token', response.token);
        setToken(response.token);
      }
      setUser(response.user || null);
      return response;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('pm_auth_token');
    setToken(null);
    clearSession();
  };

  /**
   * Performs ERC-4361 Sign-In with Ethereum flow
   */
  const signInWithEthereum = async (account, signer) => {
    if (!account || !signer) {
      throw new Error('Wallet must be connected to perform Sign-In with Ethereum.');
    }

    // SIWE requires an EIP-55 checksummed address, while some providers return
    // it in lowercase.
    let checksummedAccount;
    try {
      checksummedAccount = getAddress(account);
    } catch {
      throw new Error('Indirizzo del wallet non valido.');
    }

    try {
      // 1. Get nonce from backend
      const { nonce } = await authService.getNonce();

      // 2. Prepare SIWE message
      const domain = window.location.host;
      const origin = window.location.origin;
      const statement = 'Sign in with Ethereum to PoliMarket to authenticate your student/institutional profile.';
      const issuedAt = new Date().toISOString();

      const message = [
        `${domain} wants you to sign in with your Ethereum account:`,
        checksummedAccount,
        '',
        statement,
        '',
        `URI: ${origin}`,
        'Version: 1',
        `Chain ID: ${DEFAULT_CHAIN_ID}`,
        `Nonce: ${nonce}`,
        `Issued At: ${issuedAt}`,
      ].join('\n');

      // 3. Request cryptographic signature from user
      const signature = await signer.signMessage(message);

      // 4. Send to backend for verification (pairs the wallet when the session
      //    is authenticated, otherwise logs the wallet owner in)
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
      setDrafts(profile.drafts || []);
      return profile;
    } catch (err) {
      console.error('Failed to refresh profile:', err);
    }
  };

  const value = {
    user,
    portfolio,
    drafts,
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

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
