const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying PoliMarket contracts with account:", deployer.address);

  const Strategy = await hre.ethers.getContractFactory("ParimutuelStrategy");
  const strategy = await Strategy.deploy();
  await strategy.waitForDeployment();
  const strategyAddress = await strategy.getAddress();
  console.log("ParimutuelStrategy deployed at:", strategyAddress);

  // Configure first 3 signers as default oracles for local testing
  const signers = await hre.ethers.getSigners();
  const oracles = [
    signers[1]?.address || deployer.address,
    signers[2]?.address || deployer.address,
    signers[3]?.address || deployer.address,
  ];

  const Factory = await hre.ethers.getContractFactory("MarketFactory");
  const factory = await Factory.deploy(oracles);
  await factory.waitForDeployment();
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

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
