// Exports to ../shared everything the backend and the frontend need from the
// contracts: ABIs, deployment addresses and payout test vectors.
//
//   npm run export:shared            (= npx hardhat run scripts/export-shared.js)
//
// Run it again after changing a contract or after a new deploy.js run.
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

const SHARED_DIR = path.join(__dirname, "..", "..", "shared");
const DEPLOYMENTS_DIR = path.join(__dirname, "..", "deployments");
const CONTRACTS = ["MarketFactory", "CampusMarket", "IPayoutStrategy", "ParimutuelStrategy"];

const ETH = 10n ** 18n;
const FINNEY = 10n ** 15n;

// [name, stake, winningPool, totalPool]
const PAYOUT_CASES = [
  ["even pools: the winner doubles", 1n * ETH, 1n * ETH, 2n * ETH],
  ["3:1 pools: winning majority", 3n * ETH, 3n * ETH, 4n * ETH],
  ["1:3 pools: winning minority", 1n * ETH, 1n * ETH, 4n * ETH],
  ["no losing stakes: stake returned", 2n * ETH, 5n * ETH, 5n * ETH],
  ["small stake in a large pool", 1n * FINNEY, 7n * ETH, 10n * ETH],
  ["rounding down (non-terminating ratio)", 1n * ETH, 3n * ETH, 10n * ETH],
  ["rounding down to a few wei", 1n, 3n, 10n],
  ["1 wei stake, 1 ETH winning pool", 1n, 1n * ETH, 2n * ETH],
  ["sum of fractions (A of 3)", 1n * ETH, 6n * ETH, 7n * ETH],
  ["sum of fractions (B of 3)", 2n * ETH, 6n * ETH, 7n * ETH],
  ["sum of fractions (C of 3)", 3n * ETH, 6n * ETH, 7n * ETH],
  ["large pools (1M ETH)", 123456n * ETH, 400000n * ETH, 1000000n * ETH],
];

const REVERT_CASES = [["empty winning pool", 1n, 0n, 1n]];

// Full markets: per-user stakes -> payouts of the winners, total paid and dust
// left in the contract by integer division.
const SCENARIOS = [
  {
    name: "IN_FAVOR wins, three winners, one loser",
    winningOutcome: "IN_FAVOR",
    stakes: [
      { user: "A", outcome: "IN_FAVOR", amount: 1n * ETH },
      { user: "B", outcome: "IN_FAVOR", amount: 2n * ETH },
      { user: "C", outcome: "IN_FAVOR", amount: 3n * ETH },
      { user: "D", outcome: "AGAINST", amount: 1n * ETH },
    ],
  },
  {
    name: "AGAINST wins, repeated stakes by the same user",
    winningOutcome: "AGAINST",
    stakes: [
      { user: "A", outcome: "AGAINST", amount: 250n * FINNEY },
      { user: "A", outcome: "AGAINST", amount: 250n * FINNEY },
      { user: "B", outcome: "IN_FAVOR", amount: 3n * ETH },
      { user: "C", outcome: "AGAINST", amount: 1n * ETH },
      { user: "C", outcome: "IN_FAVOR", amount: 1n * ETH },
    ],
  },
];

function writeJson(relativePath, data) {
  const file = path.join(SHARED_DIR, relativePath);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
  console.log("  wrote", path.relative(path.join(SHARED_DIR, ".."), file));
}

async function exportAbis() {
  await hre.run("compile", { quiet: true });
  for (const name of CONTRACTS) {
    const { abi } = await hre.artifacts.readArtifact(name);
    writeJson(`abis/${name}.json`, abi);
  }
}

function exportDeployments() {
  const files = fs.existsSync(DEPLOYMENTS_DIR)
    ? fs.readdirSync(DEPLOYMENTS_DIR).filter((f) => f.endsWith(".json") && f !== "hardhat.json")
    : [];
  if (files.length === 0) {
    console.warn("  no deployments found: run deploy.js on localhost or sepolia first");
  }
  for (const file of files) {
    const d = JSON.parse(fs.readFileSync(path.join(DEPLOYMENTS_DIR, file), "utf-8"));
    writeJson(`deployments/${file}`, {
      network: d.network,
      chainId: d.chainId ?? null,
      deployBlock: d.deployBlock ?? null,
      marketFactory: d.marketFactory,
      parimutuelStrategy: d.parimutuelStrategy,
      oracles: d.oracles,
      admin: d.admin,
    });
  }
}

async function exportPayoutVectors() {
  // Payouts come from the real contract, on the in-process Hardhat network
  if (hre.network.name !== "hardhat") {
    throw new Error("Run the export on the in-process network (without --network)");
  }
  const Strategy = await hre.ethers.getContractFactory("ParimutuelStrategy");
  const strategy = await Strategy.deploy();
  await strategy.waitForDeployment();
  const payout = (stake, winningPool, totalPool) => strategy.payout(stake, winningPool, totalPool);

  // The JS reference shipped in shared/ must give exactly the same results
  const reference = await import(pathToFileURL(path.join(SHARED_DIR, "payout.js")).href);
  const check = (label, onChain, offChain) => {
    if (onChain !== offChain) throw new Error(`${label}: contract ${onChain} != shared/payout.js ${offChain}`);
  };

  const cases = [];
  for (const [name, stake, winningPool, totalPool] of PAYOUT_CASES) {
    const result = await payout(stake, winningPool, totalPool);
    check(name, result, reference.parimutuelPayout(stake, winningPool, totalPool));
    cases.push({
      name,
      stake: stake.toString(),
      winningPool: winningPool.toString(),
      totalPool: totalPool.toString(),
      payout: result.toString(),
    });
  }

  const reverts = [];
  for (const [name, stake, winningPool, totalPool] of REVERT_CASES) {
    let reason = null;
    try {
      await payout(stake, winningPool, totalPool);
    } catch (err) {
      const message = err.revert?.args?.[0] ?? err.reason ?? err.message;
      reason = /reason string '(.*)'/.exec(message)?.[1] ?? message;
    }
    if (!reason) throw new Error(`${name}: the contract did not revert`);
    reverts.push({
      name,
      stake: stake.toString(),
      winningPool: winningPool.toString(),
      totalPool: totalPool.toString(),
      reason,
    });
  }

  const scenarios = [];
  for (const scenario of SCENARIOS) {
    const sum = (outcome) =>
      scenario.stakes.filter((s) => s.outcome === outcome).reduce((acc, s) => acc + s.amount, 0n);
    const totalInFavor = sum("IN_FAVOR");
    const totalAgainst = sum("AGAINST");
    const totalPool = totalInFavor + totalAgainst;
    const winningPool = scenario.winningOutcome === "IN_FAVOR" ? totalInFavor : totalAgainst;

    // the contract pays each winner once, on the sum of its winning stakes
    const winners = new Map();
    for (const s of scenario.stakes.filter((s) => s.outcome === scenario.winningOutcome)) {
      winners.set(s.user, (winners.get(s.user) ?? 0n) + s.amount);
    }
    const payouts = [];
    let totalPaid = 0n;
    for (const [user, stake] of winners) {
      const amount = await payout(stake, winningPool, totalPool);
      check(`${scenario.name} / ${user}`, amount, reference.parimutuelPayout(stake, winningPool, totalPool));
      totalPaid += amount;
      payouts.push({ user, winningStake: stake.toString(), payout: amount.toString() });
    }
    scenarios.push({
      name: scenario.name,
      winningOutcome: scenario.winningOutcome,
      stakes: scenario.stakes.map((s) => ({ ...s, amount: s.amount.toString() })),
      totalInFavor: totalInFavor.toString(),
      totalAgainst: totalAgainst.toString(),
      totalPool: totalPool.toString(),
      payouts,
      totalPaid: totalPaid.toString(),
      dust: (totalPool - totalPaid).toString(),
    });
  }

  writeJson("test-vectors/payouts.json", {
    description: "Payout test vectors generated by calling ParimutuelStrategy.payout() on Hardhat",
    formula: "payout = stake * totalPool / winningPool (uint256 integer division, rounds down)",
    units: "all amounts are Wei, as decimal strings",
    cases,
    reverts,
    scenarios,
  });
}

async function main() {
  console.log("Exporting to shared/");
  await exportAbis();
  exportDeployments();
  await exportPayoutVectors();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
