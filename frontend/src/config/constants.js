// Application Constants and Configuration

export const MARKET_STATES = {
  DRAFT: 'DRAFT',
  OPEN: 'OPEN',
  PENDING: 'PENDING',
  RESOLVED: 'RESOLVED',
  CANCELLED: 'CANCELLED',
};

export const MARKET_OUTCOMES = {
  IN_FAVOR: 'IN_FAVOR', // 0 on-chain
  AGAINST: 'AGAINST',   // 1 on-chain
};

export const USER_ROLES = {
  STUDENT: 'STUDENT',
  REPRESENTATIVE: 'REPRESENTATIVE',
  ORACLE_ADMIN: 'ORACLE_ADMIN',
};

export const NETWORKS = {
  SEPOLIA: {
    chainId: 11155111,
    hexChainId: '0xaa36a7',
    name: 'Ethereum Sepolia Testnet',
    currency: 'ETH',
    rpcUrl: 'https://rpc.sepolia.org',
    blockExplorerUrl: 'https://sepolia.etherscan.io',
  },
  HARDHAT: {
    chainId: 31337,
    hexChainId: '0x7a69',
    name: 'Hardhat Localhost',
    currency: 'ETH',
    rpcUrl: 'http://127.0.0.1:8545',
    blockExplorerUrl: '',
  },
};

export const DEFAULT_CHAIN_ID = 31337;

export const CONTRACT_ADDRESSES = {
  MARKET_FACTORY: '0x0000000000000000000000000000000000000000',
  PARIMUTUEL_STRATEGY: '0x0000000000000000000000000000000000000000',
};

// The backend mounts its routes at the origin root (/auth, /markets, ...) and
// listens on port 5000, so the frontend has to target that origin directly.
const BACKEND_HOST =
  typeof window !== 'undefined' && window.location.hostname ? window.location.hostname : 'localhost';
const BACKEND_ORIGIN = `http://${BACKEND_HOST}:5000`;

export const API_BASE_URL = BACKEND_ORIGIN;

export const SOCKET_URL = BACKEND_ORIGIN;
