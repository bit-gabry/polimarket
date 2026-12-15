const hre = require("hardhat");
const { vars } = require("hardhat/config");
const fs = require("fs");
const path = require("path");

const LOCAL_NETWORKS = ["hardhat", "localhost"];

// Oracle committee: ORACLE_ADDRESSES (3 comma-separated addresses) when set,
// otherwise signers #1-#3 on local networks. On public networks the variable is
// mandatory: a committee made only of the deployer could never reach quorum.
async function resolveOracles(deployer) {
  const configured = vars
    .get("ORACLE_ADDRESSES", "")
    .split(",")
    .map((address) => address.trim())
    .filter(Boolean);
  if (configured.length > 0) {
    if (configured.length !== 3 || !configured.every((address) => hre.ethers.isAddress(address))) {
      throw new Error("ORACLE_ADDRESSES must contain exactly 3 comma-separated addresses");
    }
    return configured.map((address) => hre.ethers.getAddress(address));
  }
  if (!LOCAL_NETWORKS.includes(hre.network.name)) {
    throw new Error(
      `Set the oracle committee before deploying on ${hre.network.name}: npx hardhat vars set ORACLE_ADDRESSES`
    );
  }
  const signers = await hre.ethers.getSigners();
  return [1, 2, 3].map((i) => signers[i]?.address || deployer.address);
}

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying PoliMarket contracts with account:", deployer.address);

  const Strategy = await hre.ethers.getContractFactory("ParimutuelStrategy");
  const strategy = await Strategy.deploy();
  await strategy.waitForDeployment();
  const strategyAddress = await strategy.getAddress();
  console.log("ParimutuelStrategy deployed at:", strategyAddress);

  const oracles = await resolveOracles(deployer);

  const Factory = await hre.ethers.getContractFactory("MarketFactory");
  const factory = await Factory.deploy(oracles);
  await factory.waitForDeployment();
  // Block of the factory deployment: the ingestion engine starts reading logs here
  const factoryReceipt = await factory.deploymentTransaction().wait();
  const factoryAddress = await factory.getAddress();
  console.log("MarketFactory deployed at:", factoryAddress);

  // Authorize initial payout strategy in the factory
  const tx = await factory.setStrategyStatus(strategyAddress, true);
  await tx.wait();
  console.log("Allowlisted default strategy on MarketFactory");

  // Persist deployment addresses for consumer services and scripts
  const deploymentsDir = path.join(__dirname, "..", "deployments");
  if (!fs.existsSync(deploymentsDir)) {
    fs.mkdirSync(deploymentsDir, { recursive: true });
  }

  const deploymentData = {
    network: hre.network.name,
    chainId: Number((await hre.ethers.provider.getNetwork()).chainId),
    deployBlock: factoryReceipt.blockNumber,
    admin: deployer.address,
    parimutuelStrategy: strategyAddress,
    marketFactory: factoryAddress,
    oracles: oracles,
    timestamp: new Date().toISOString(),
  };

  const deploymentFile = path.join(deploymentsDir, `${hre.network.name}.json`);
  fs.writeFileSync(deploymentFile, JSON.stringify(deploymentData, null, 2));
  console.log("Deployment info saved to:", deploymentFile);
}

// Run directly (npx hardhat run scripts/deploy.js) or reused by deploy-local.js
if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { main };
