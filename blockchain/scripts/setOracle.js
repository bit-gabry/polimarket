// Update the oracle committee stored in MarketFactory.
//
// The factory keeps a fixed address[3] oracleRegistry, set in the constructor
// and changeable only by the admin (setOracleRegistry). "Adding" an oracle
// therefore means replacing one of the three slots: the other two are kept.
//
// Usage:
//   ORACLE_ADDRESS=0xNewOracle npx hardhat run scripts/setOracle.js --network localhost
//   ORACLE_ADDRESS=0xNewOracle ORACLE_SLOT=1 npx hardhat run scripts/setOracle.js --network localhost
//   ORACLE_ADDRESSES=0xA,0xB,0xC npx hardhat run scripts/setOracle.js --network localhost
//
// ORACLE_SLOT defaults to 0 (first oracle). ORACLE_ADDRESSES replaces the whole
// committee in one transaction. The factory address comes from
// deployments/<network>.json or MARKET_FACTORY_ADDRESS.
//
// Note: already-deployed markets keep the committee they were created with.
// The new registry applies to the factory whitelist permissions (oracles may
// approve representatives) and to markets created from now on.

const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const SLOTS = [0, 1, 2];

function deploymentFile() {
  return path.join(__dirname, "..", "deployments", `${hre.network.name}.json`);
}

function readDeployment() {
  const file = deploymentFile();
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf-8")) : null;
}

function resolveFactoryAddress(deployment) {
  const address = process.env.MARKET_FACTORY_ADDRESS || deployment?.marketFactory;
  if (!address) {
    throw new Error(
      "MarketFactory address not found. Deploy first or set MARKET_FACTORY_ADDRESS."
    );
  }
  if (!hre.ethers.isAddress(address)) {
    throw new Error(`Invalid MarketFactory address: ${address}`);
  }
  return hre.ethers.getAddress(address);
}

function parseAddresses(value) {
  const addresses = value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  return addresses.map((entry) => {
    if (!hre.ethers.isAddress(entry)) {
      throw new Error(`Invalid oracle address: ${entry}`);
    }
    const address = hre.ethers.getAddress(entry);
    if (address === ZERO_ADDRESS) {
      throw new Error("Oracle address cannot be the zero address");
    }
    return address;
  });
}

function resolveSlot() {
  const raw = process.env.ORACLE_SLOT ?? "0";
  if (!/^[0-2]$/.test(raw)) {
    throw new Error("ORACLE_SLOT must be 0, 1 or 2");
  }
  return Number(raw);
}

// Returns the new committee, or null when the requested address is already in
// the registry (nothing to send).
function resolveRegistry(current) {
  if (process.env.ORACLE_ADDRESSES) {
    const next = parseAddresses(process.env.ORACLE_ADDRESSES);
    if (next.length !== 3) {
      throw new Error("ORACLE_ADDRESSES must contain exactly 3 comma-separated addresses");
    }
    if (new Set(next.map((address) => address.toLowerCase())).size !== 3) {
      throw new Error("ORACLE_ADDRESSES must contain 3 distinct addresses");
    }
    return next;
  }

  if (!process.env.ORACLE_ADDRESS) {
    throw new Error(
      "Set ORACLE_ADDRESS=0x... (single slot) or ORACLE_ADDRESSES=0xA,0xB,0xC (whole committee)"
    );
  }

  const [address] = parseAddresses(process.env.ORACLE_ADDRESS);
  if (current.some((oracle) => oracle.toLowerCase() === address.toLowerCase())) {
    return null;
  }

  const slot = resolveSlot();
  const next = [...current];
  next[slot] = address;
  return next;
}

function saveDeployment(deployment, oracles) {
  if (!deployment) return;
  const updated = { ...deployment, oracles };
  fs.writeFileSync(deploymentFile(), JSON.stringify(updated, null, 2));
}

async function main() {
  const [admin] = await hre.ethers.getSigners();
  const deployment = readDeployment();
  const factoryAddress = resolveFactoryAddress(deployment);

  const Factory = await hre.ethers.getContractFactory("MarketFactory");
  const factory = Factory.attach(factoryAddress);

  const contractAdmin = await factory.admin();
  if (contractAdmin.toLowerCase() !== admin.address.toLowerCase()) {
    throw new Error(
      `Signer ${admin.address} is not the MarketFactory admin (${contractAdmin}). ` +
        "Use an admin key or run on a local network with signer #0."
    );
  }

  const current = (await factory.getOracleRegistry()).map((address) =>
    hre.ethers.getAddress(address)
  );
  console.log("MarketFactory:", factoryAddress);
  console.log("Admin:", admin.address);
  console.log("Current oracles:", current.join(", "));

  const next = resolveRegistry(current);
  if (!next) {
    console.log(`Oracle ${hre.ethers.getAddress(process.env.ORACLE_ADDRESS)} is already registered.`);
    return;
  }

  console.log("New oracles:", next.join(", "));
  if (next.every((address, index) => address.toLowerCase() === current[index].toLowerCase())) {
    console.log("Registry is unchanged, nothing to send.");
    return;
  }

  const tx = await factory.connect(admin).setOracleRegistry(next);
  console.log("Transaction:", tx.hash);
  await tx.wait();

  const stored = (await factory.getOracleRegistry()).map((address) =>
    hre.ethers.getAddress(address)
  );
  console.log("Oracle registry updated:", stored.join(", "));

  saveDeployment(deployment, stored);
  if (deployment) {
    console.log("Deployment file updated:", deploymentFile());
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
