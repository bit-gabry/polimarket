import { useState, useEffect, useCallback } from 'react';
import { web3Service } from '../services/web3Service';
import { formatWeiToEth } from '../utils/formatters';

/**
 * Reads the ETH balance exclusively for the given address (paired account wallet)
 * through a read-only `JsonRpcProvider`, independent of the active browser wallet.
 * @param {string} walletAddress
 * @returns {{ balance: string, refreshBalance: () => Promise<void> }}
 */
export function useWalletBalance(walletAddress) {
  const [balance, setBalance] = useState('—');

  const refreshBalance = useCallback(async () => {
    if (!walletAddress) {
      setBalance('—');
      return;
    }
    try {
      const bal = await web3Service.getWalletBalance(walletAddress);
      setBalance(formatWeiToEth(bal.toString(), 4));
    } catch {
      setBalance('—');
    }
  }, [walletAddress]);

  useEffect(() => {
    refreshBalance();
  }, [refreshBalance]);

  return { balance, refreshBalance };
}
