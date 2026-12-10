const { expect } = require("chai");
const { ethers } = require("hardhat");
const vectors = require("../../shared/test-vectors/payouts.json");

describe("ParimutuelStrategy", function () {
  let strategy;

  before(async function () {
    strategy = await (await ethers.getContractFactory("ParimutuelStrategy")).deploy();
  });

  it("pays stake * totalPool / winningPool, rounded down", async function () {
    expect(await strategy.payout(1n, 3n, 10n)).to.equal(3n);
    expect(await strategy.payout(ethers.parseEther("1"), ethers.parseEther("1"), ethers.parseEther("2")))
      .to.equal(ethers.parseEther("2"));
  });

  it("matches every shared test vector", async function () {
    for (const v of vectors.cases) {
      expect(await strategy.payout(v.stake, v.winningPool, v.totalPool), v.name).to.equal(BigInt(v.payout));
    }
  });

  it("reverts on an empty winning pool", async function () {
    await expect(strategy.payout(1n, 0n, 1n)).to.be.revertedWith("Winning pool must be > 0");
  });
});
