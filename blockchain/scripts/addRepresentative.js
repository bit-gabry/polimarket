const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [admin, , , , representativeSigner] = await hre.ethers.getSigners();
  const representativeAddress = representativeSigner.address;

  console.log("Admin account:", admin.address);
  console.log("Adding representative wallet (Signer #4):", representativeAddress);

  // Load deployed factory address from local artifact or environment variable
  const deploymentFile = path.join(
    __dirname,
    "..",
    "deployments",
    `${hre.network.name}.json`
  );

  let factoryAddress;
  if (fs.existsSync(deploymentFile)) {
    const deploymentData = JSON.parse(fs.readFileSync(deploymentFile, "utf-8"));
    factoryAddress = deploymentData.marketFactory;
  } else {
    factoryAddress = process.env.MARKET_FACTORY_ADDRESS;
  }

  if (!factoryAddress) {
    throw new Error(
      "MarketFactory address not found. Run deploy.js first or set MARKET_FACTORY_ADDRESS."
    );
  }

  const Factory = await hre.ethers.getContractFactory("MarketFactory");
  const factory = Factory.attach(factoryAddress).connect(admin);

  const isAlreadyRep = await factory.isWhitelistedRepresentative(representativeAddress);
  if (isAlreadyRep) {
    console.log(`Wallet ${representativeAddress} is already a whitelisted representative.`);
    return;
  }

  const tx = await factory.setRepresentativeStatus(representativeAddress, true);
  await tx.wait();

  console.log(`Successfully whitelisted representative: ${representativeAddress}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
