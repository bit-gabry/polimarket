/**
 * Web3 Context & Provider
 * Handles browser wallet detection (EIP-1193), account connection, network switching,
 * and ethers.js BrowserProvider/Signer management.
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { BrowserProvider } from 'ethers';
import { NETWORKS, DEFAULT_CHAIN_ID } from '../config/constants';

const Web3Context = createContext(null);

export function Web3Provider({ children }) {
  const [account, setAccount] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [provider, setProvider] = useState(null);
  const [signer, setSigner] = useState(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState(null);

  const isSepolia = chainId === NETWORKS.SEPOLIA.chainId;
  const isHardhat = chainId === NETWORKS.HARDHAT.chainId;
  const isCorrectNetwork = isSepolia || isHardhat;

  // Initialize Provider if ethereum is injected
  const initProvider = useCallback(async () => {
    if (typeof window !== 'undefined' && window.ethereum) {
      try {
        const browserProvider = new BrowserProvider(window.ethereum);
        setProvider(browserProvider);

        const network = await browserProvider.getNetwork();
        setChainId(Number(network.chainId));

        const accounts = await browserProvider.listAccounts();
        if (accounts.length > 0) {
          const activeSigner = await browserProvider.getSigner();
          setAccount(accounts[0].address);
          setSigner(activeSigner);
        }
      } catch (err) {
        console.error('Failed to initialize web3 provider:', err);
      }
    }
  }, []);

  useEffect(() => {
    initProvider();

    if (window.ethereum) {
      const handleAccountsChanged = async (accounts) => {
        if (accounts.length === 0) {
          setAccount(null);
          setSigner(null);
        } else if (provider) {
          setAccount(accounts[0]);
          const newSigner = await provider.getSigner();
          setSigner(newSigner);
        }
      };

      const handleChainChanged = (newChainId) => {
        setChainId(Number(newChainId));
        // Recommended by MetaMask: reload or re-initialize
        window.location.reload();
      };

      window.ethereum.on('accountsChanged', handleAccountsChanged);
      window.ethereum.on('chainChanged', handleChainChanged);

      return () => {
        window.ethereum.removeListener('accountsChanged', handleAccountsChanged);
        window.ethereum.removeListener('chainChanged', handleChainChanged);
      };
    }
  }, [initProvider, provider]);

  const connectWallet = async () => {
    if (!window.ethereum) {
      setError('No Web3 wallet detected. Please install MetaMask.');
      alert('MetaMask is required to interact with PoliMarket. Please install it to continue.');
      return;
    }

    setIsConnecting(true);
    setError(null);

    try {
      const browserProvider = new BrowserProvider(window.ethereum);
      const accounts = await browserProvider.send('eth_requestAccounts', []);
      const activeSigner = await browserProvider.getSigner();
      const network = await browserProvider.getNetwork();

      setProvider(browserProvider);
      setAccount(accounts[0]);
      setSigner(activeSigner);
      setChainId(Number(network.chainId));
      return { account: accounts[0], signer: activeSigner };
    } catch (err) {
      console.error('User rejected wallet connection:', err);
      setError(err.message || 'Failed to connect wallet');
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
