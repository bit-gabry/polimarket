/**
 * Web3 Context & Provider
 * Handles browser wallet detection (EIP-1193), account connection, network switching,
 * and ethers.js BrowserProvider/Signer management.
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { BrowserProvider, getAddress } from 'ethers';
import { NETWORKS, DEFAULT_CHAIN_ID } from '../config/constants';
import { getInjectedProvider, WALLET_LABELS } from '../utils/walletProviders';

const Web3Context = createContext(null);

export function Web3Provider({ children }) {
  const [account, setAccount] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [injectedProvider, setInjectedProvider] = useState(() =>
    typeof window !== 'undefined' ? window.ethereum || null : null
  );
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState(null);

  const isSepolia = chainId === NETWORKS.SEPOLIA.chainId;
  const isHardhat = chainId === NETWORKS.HARDHAT.chainId;
  const isCorrectNetwork = isSepolia || isHardhat;

  const toChecksummed = (value) => {
    try {
      return getAddress(value);
    } catch {
      return value;
    }
  };

  // Initialize Provider if an injected wallet is available
  const initProvider = useCallback(async () => {
    const injected = getInjectedProvider();
    if (!injected) return;
    setInjectedProvider(injected);
    try {
      const browserProvider = new BrowserProvider(injected);
      setProvider(browserProvider);

      const network = await browserProvider.getNetwork();
      setChainId(Number(network.chainId));

      const accounts = await browserProvider.listAccounts();
      if (accounts.length > 0) {
        const activeSigner = await browserProvider.getSigner();
        setAccount(toChecksummed(accounts[0].address));
        setSigner(activeSigner);
      }
    } catch (err) {
      console.error('Failed to initialize web3 provider:', err);
    }
  }, []);

  useEffect(() => {
    initProvider();
  }, [initProvider]);

  useEffect(() => {
    if (!injectedProvider?.on) return undefined;

    const handleAccountsChanged = async (accounts) => {
      if (accounts.length === 0) {
        setAccount(null);
        setSigner(null);
      } else {
        setAccount(toChecksummed(accounts[0]));
        const browserProvider = new BrowserProvider(injectedProvider);
        const newSigner = await browserProvider.getSigner();
        setProvider(browserProvider);
        setSigner(newSigner);
      }
    };

    const handleChainChanged = (newChainId) => {
      setChainId(Number(newChainId));
      // Recommended by MetaMask: reload or re-initialize
      window.location.reload();
    };

    injectedProvider.on('accountsChanged', handleAccountsChanged);
    injectedProvider.on('chainChanged', handleChainChanged);

    return () => {
      injectedProvider.removeListener?.('accountsChanged', handleAccountsChanged);
      injectedProvider.removeListener?.('chainChanged', handleChainChanged);
    };
  }, [injectedProvider]);

  const connectWallet = async (walletCode) => {
    const injected = getInjectedProvider(walletCode);
    if (!injected) {
      const label = WALLET_LABELS[walletCode] || 'Wallet';
      const message = `${label} non è stato rilevato in questo browser. Installa l'estensione o scegli un altro wallet.`;
      setError(message);
      throw new Error(message);
    }

    setIsConnecting(true);
    setError(null);

    try {
      const browserProvider = new BrowserProvider(injected);
      const accounts = await browserProvider.send('eth_requestAccounts', []);
      if (!accounts?.length) {
        throw new Error('Nessun account autorizzato dal wallet.');
      }
      const activeSigner = await browserProvider.getSigner();
      const network = await browserProvider.getNetwork();

      setInjectedProvider(injected);
      setProvider(browserProvider);
      setAccount(toChecksummed(accounts[0]));
      setSigner(activeSigner);
      setChainId(Number(network.chainId));
      return { account: toChecksummed(accounts[0]), signer: activeSigner };
    } catch (err) {
      const message =
        err?.code === 4001 || err?.code === 'ACTION_REJECTED'
          ? 'Richiesta annullata nel wallet.'
          : err?.shortMessage || err?.message || 'Connessione al wallet non riuscita.';
      console.error('Wallet connection failed:', err);
      setError(message);
      throw new Error(message);
    } finally {
      setIsConnecting(false);
    }
  };

  const disconnectWallet = () => {
    setAccount(null);
    setSigner(null);
  };

  const switchNetwork = async (targetChainId = DEFAULT_CHAIN_ID) => {
    if (!window.ethereum) return;
    const targetNetwork = targetChainId === NETWORKS.SEPOLIA.chainId ? NETWORKS.SEPOLIA : NETWORKS.HARDHAT;

    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: targetNetwork.hexChainId }],
      });
    } catch (switchError) {
      // 4902 code indicates that the chain has not been added to MetaMask
      if (switchError.code === 4902) {
        try {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [
              {
                chainId: targetNetwork.hexChainId,
                chainName: targetNetwork.name,
                rpcUrls: [targetNetwork.rpcUrl],
                nativeCurrency: {
                  name: 'Ethereum',
                  symbol: 'ETH',
                  decimals: 18,
                },
                blockExplorerUrls: targetNetwork.blockExplorerUrl ? [targetNetwork.blockExplorerUrl] : [],
              },
            ],
          });
        } catch (addError) {
          console.error('Failed to add network to wallet:', addError);
        }
      } else {
        console.error('Failed to switch network:', switchError);
      }
    }
  };

  const value = {
    account,
    chainId,
    provider,
    signer,
    isConnecting,
    isConnected: !!account,
    isCorrectNetwork,
    isSepolia,
    isHardhat,
    error,
    connectWallet,
    disconnectWallet,
    switchNetwork,
  };

  return <Web3Context.Provider value={value}>{children}</Web3Context.Provider>;
}

export function useWeb3() {
  const context = useContext(Web3Context);
  if (!context) {
    throw new Error('useWeb3 must be used within a Web3Provider');
  }
  return context;
}
