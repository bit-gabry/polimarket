require("@nomicfoundation/hardhat-toolbox");
const { vars } = require("hardhat/config");

const networks = {
  hardhat: {
    chainId: 31337,
  },
  // Node started with `npm run node`; docker-compose points it to the
  // blockchain container (LOCALHOST_RPC_URL=http://blockchain:8545)
  localhost: {
    url: process.env.LOCALHOST_RPC_URL || "http://127.0.0.1:8545",
  },
};

// docker-compose sets HARDHAT_MINING_INTERVAL: besides mining each
// transaction, the node mines a block every N ms like a real chain, so block
// time and confirmations advance even when nobody sends transactions.
// Blocks mined in the same second share its timestamp: otherwise every block
// adds 1 s and the chain clock runs ahead of the Keeper's clock.
if (process.env.HARDHAT_MINING_INTERVAL) {
  networks.hardhat.mining = { auto: true, interval: Number(process.env.HARDHAT_MINING_INTERVAL) };
  networks.hardhat.allowBlocksWithSameTimestamp = true;
}

// Sepolia is enabled only when both variables are set. They are stored by
// Hardhat outside the repository, so keys never end up in git:
//   npx hardhat vars set SEPOLIA_RPC_URL
//   npx hardhat vars set SEPOLIA_PRIVATE_KEY
if (vars.has("SEPOLIA_RPC_URL") && vars.has("SEPOLIA_PRIVATE_KEY")) {
  networks.sepolia = {
    url: vars.get("SEPOLIA_RPC_URL"),
    accounts: [vars.get("SEPOLIA_PRIVATE_KEY")],
    chainId: 11155111,
  };
}

module.exports = {
  solidity: "0.8.24",
  networks,
};
