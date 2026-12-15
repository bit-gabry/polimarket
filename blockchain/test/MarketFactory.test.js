const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture } = require("@nomicfoundation/hardhat-network-helpers");
const { anyValue } = require("@nomicfoundation/hardhat-chai-matchers/withArgs");
const { deployFixture, State } = require("./fixtures");

describe("MarketFactory", function () {
  describe("administration", function () {
    it("sets the deployer as admin and stores the oracle registry", async function () {
      const { factory, admin, oracles } = await loadFixture(deployFixture);
      expect(await factory.admin()).to.equal(admin.address);
      expect(await factory.getOracleRegistry()).to.deep.equal(oracles.map((o) => o.address));
    });

    it("only the admin can change whitelist, strategies and oracles", async function () {
      const { factory, outsider, alice } = await loadFixture(deployFixture);
      const f = factory.connect(outsider);
      await expect(f.setRepresentativeStatus(alice.address, true)).to.be.revertedWith("Only admin or oracle");
      await expect(f.setStrategyStatus(alice.address, true)).to.be.revertedWith("Only admin");
      await expect(f.setOracleRegistry([alice.address, alice.address, alice.address])).to.be.revertedWith("Only admin");
    });

    it("lets an oracle of the registry whitelist and remove a representative", async function () {
      const { factory, oracles, alice } = await loadFixture(deployFixture);
      const f = factory.connect(oracles[1]);
      await expect(f.setRepresentativeStatus(alice.address, true))
        .to.emit(factory, "RepresentativeStatusChanged").withArgs(alice.address, true);
      expect(await factory.isWhitelistedRepresentative(alice.address)).to.equal(true);
      await f.setRepresentativeStatus(alice.address, false);
      expect(await factory.isWhitelistedRepresentative(alice.address)).to.equal(false);
    });

    it("does not let an oracle change strategies or the oracle registry", async function () {
      const { factory, oracles, alice } = await loadFixture(deployFixture);
      const f = factory.connect(oracles[0]);
      await expect(f.setStrategyStatus(alice.address, true)).to.be.revertedWith("Only admin");
      await expect(f.setOracleRegistry([alice.address, alice.address, alice.address])).to.be.revertedWith("Only admin");
    });

    it("stops a removed oracle from changing the whitelist", async function () {
      const { factory, oracles, alice, bob, carol } = await loadFixture(deployFixture);
      await factory.setOracleRegistry([alice.address, bob.address, carol.address]);
      await expect(factory.connect(oracles[0]).setRepresentativeStatus(alice.address, true))
        .to.be.revertedWith("Only admin or oracle");
    });

    it("emits events when the admin updates the configuration", async function () {
      const { factory, alice, bob, carol } = await loadFixture(deployFixture);
      await expect(factory.setRepresentativeStatus(alice.address, true))
        .to.emit(factory, "RepresentativeStatusChanged").withArgs(alice.address, true);
      await expect(factory.setStrategyStatus(bob.address, false))
        .to.emit(factory, "StrategyStatusChanged").withArgs(bob.address, false);
      const registry = [alice.address, bob.address, carol.address];
      await expect(factory.setOracleRegistry(registry)).to.emit(factory, "OracleRegistryUpdated").withArgs(registry);
      expect(await factory.getOracleRegistry()).to.deep.equal(registry);
    });
  });

  describe("createMarket", function () {
    it("deploys an isolated market with the committee and the timeline", async function () {
      const { factory, createMarket, rep, oracles, strategy } = await loadFixture(deployFixture);
      const { market, t, hash, tx } = await createMarket();
      const address = await market.getAddress();

      await expect(tx).to.emit(factory, "MarketCreated").withArgs(
        address, rep.address, hash, await strategy.getAddress(),
        t.deadline, t.trialStart, t.trialEnd, t.resolutionDeadline, oracles.map((o) => o.address),
      );
      expect(await factory.getDeployedMarkets()).to.deep.equal([address]);
      expect(await factory.deployedMarkets(0)).to.equal(address);
      expect(await market.factory()).to.equal(await factory.getAddress());
      expect(await market.creator()).to.equal(rep.address);
      expect(await market.metadataHash()).to.equal(hash);
      expect(await market.payoutStrategy()).to.equal(await strategy.getAddress());
      expect(await market.getOracles()).to.deep.equal(oracles.map((o) => o.address));
      expect(await market.currentState()).to.equal(State.OPEN);
    });

    it("rejects callers that are not whitelisted representatives", async function () {
      const { factory, strategy, outsider, timeline } = await loadFixture(deployFixture);
      const t = await timeline();
      await expect(
        factory.connect(outsider).createMarket(ethers.ZeroHash, await strategy.getAddress(), t.deadline, t.trialStart, t.trialEnd, t.resolutionDeadline),
      ).to.be.revertedWith("Not a whitelisted representative");
    });

    it("rejects strategies that are not allow-listed", async function () {
      const { factory, rep, outsider, timeline } = await loadFixture(deployFixture);
      const t = await timeline();
      await expect(
        factory.connect(rep).createMarket(ethers.ZeroHash, outsider.address, t.deadline, t.trialStart, t.trialEnd, t.resolutionDeadline),
      ).to.be.revertedWith("Strategy not allowlisted");
    });

    it("rejects invalid timelines", async function () {
      const { createMarket, timeline } = await loadFixture(deployFixture);
      const t = await timeline();
      await expect(createMarket({ trialStart: t.deadline - 1 })).to.be.revertedWith("Invalid trial timeline");
      await expect(createMarket({ trialEnd: t.trialStart })).to.be.revertedWith("Invalid trial timeline");
      await expect(createMarket({ resolutionDeadline: t.trialEnd })).to.be.revertedWith(
        "Resolution deadline must be after trial end",
      );
    });

    it("rejects a representative who is also an oracle", async function () {
      const { factory, strategy, oracles, timeline } = await loadFixture(deployFixture);
      const t = await timeline();
      for (const oracle of oracles) {
        await factory.setRepresentativeStatus(oracle.address, true);
        await expect(
          factory.connect(oracle).createMarket(ethers.ZeroHash, await strategy.getAddress(), t.deadline, t.trialStart, t.trialEnd, t.resolutionDeadline),
        ).to.be.revertedWith("Creator cannot be an oracle");
      }
    });

    it("keeps the committee of existing markets when the registry changes", async function () {
      const { factory, createMarket, oracles, alice, bob, carol } = await loadFixture(deployFixture);
      const { market } = await createMarket();
      await factory.setOracleRegistry([alice.address, bob.address, carol.address]);
      expect(await market.getOracles()).to.deep.equal(oracles.map((o) => o.address));
      const { tx } = await createMarket();
      await expect(tx).to.emit(factory, "MarketCreated").withArgs(
        anyValue, anyValue, anyValue, anyValue, anyValue, anyValue, anyValue, anyValue,
        [alice.address, bob.address, carol.address],
      );
    });
  });
});
