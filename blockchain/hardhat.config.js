require("@nomicfoundation/hardhat-toolbox");
const { vars } = require("hardhat/config");

const networks = {
  hardhat: {
    chainId: 31337,
  },
};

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
