// Shared fixture: strategy + factory deployed like scripts/deploy.js, a
// whitelisted representative and a helper that creates markets.
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

const ETH = ethers.parseEther("1");
const State = { OPEN: 0n, PENDING: 1n, RESOLVED: 2n, CANCELLED: 3n };
const Outcome = { IN_FAVOR: 0n, AGAINST: 1n };
const HOUR = 3600;

async function deployFixture() {
  const [admin, oracle1, oracle2, oracle3, rep, alice, bob, carol, outsider] = await ethers.getSigners();
  const strategy = await (await ethers.getContractFactory("ParimutuelStrategy")).deploy();
  const factory = await (await ethers.getContractFactory("MarketFactory")).deploy([
    oracle1.address,
    oracle2.address,
    oracle3.address,
  ]);
  await factory.setStrategyStatus(await strategy.getAddress(), true);
  await factory.setRepresentativeStatus(rep.address, true);

  /** Timeline relative to the latest block: deadline +1h, trial 1h, resolution window 1h. */
  async function timeline(overrides = {}) {
    const now = await time.latest();
    return {
      deadline: now + HOUR,
      trialStart: now + HOUR,
      trialEnd: now + 2 * HOUR,
      resolutionDeadline: now + 3 * HOUR,
      ...overrides,
    };
  }

  async function createMarket(overrides = {}) {
    const t = await timeline(overrides);
    const hash = overrides.metadataHash ?? ethers.id(`proposal-${Math.random()}`);
    const tx = await factory
      .connect(rep)
      .createMarket(hash, await strategy.getAddress(), t.deadline, t.trialStart, t.trialEnd, t.resolutionDeadline);
    const receipt = await tx.wait();
    const event = receipt.logs.map((l) => factory.interface.parseLog(l)).find((e) => e?.name === "MarketCreated");
    const market = await ethers.getContractAt("CampusMarket", event.args.marketAddress);
    return { market, t, hash, tx, receipt };
  }

  return {
    admin, oracles: [oracle1, oracle2, oracle3], rep, alice, bob, carol, outsider,
    strategy, factory, timeline, createMarket,
  };
}

module.exports = { deployFixture, ETH, State, Outcome, HOUR };
