// Deploy step of docker-compose (service "contracts"): deploys to the local
// node only once, then the ingestion engine reads deployments/localhost.json.
//
//   npx hardhat run scripts/deploy-local.js --network localhost
//
// - no deployments/localhost.json          -> deploy (new stack)
// - file present, MarketFactory has code   -> already deployed, nothing to do
// - file present, no code at that address  -> the node restarted with an empty
//   chain while PostgreSQL and Redis still hold the old one: stop and ask for
//   a full reset, otherwise new markets would reuse the old addresses
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");
const { main: deploy } = require("./deploy.js");

async function main() {
  if (hre.network.name !== "localhost") {
    throw new Error("deploy-local.js is only for the local node (--network localhost)");
  }
  const file = path.join(__dirname, "..", "deployments", "localhost.json");
  if (!fs.existsSync(file)) {
    await deploy();
    return;
  }
  const { marketFactory } = JSON.parse(fs.readFileSync(file, "utf-8"));
  if ((await hre.ethers.provider.getCode(marketFactory)) !== "0x") {
    console.log(`MarketFactory already deployed at ${marketFactory}: nothing to do`);
    return;
  }
  throw new Error(
    `No contract at ${marketFactory}: the local chain was reset, but PostgreSQL and Redis ` +
      "still hold the old one. Reset the whole stack: docker compose down -v && docker compose up -d"
  );
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
