const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");
const { deployFixture, ETH, State, Outcome } = require("./fixtures");

// Market created, stakes placed, deadline passed and closed: ready for attestations
async function pendingFixture() {
  const f = await deployFixture();
  const { market, t } = await f.createMarket();
  await market.connect(f.alice).stakeInFavor({ value: 3n * ETH });
  await market.connect(f.bob).stakeAgainst({ value: ETH });
  await market.connect(f.carol).stakeInFavor({ value: ETH });
  await time.increaseTo(t.deadline);
  await market.closeMarket();
  await time.increaseTo(t.trialEnd);
  return { ...f, market, t };
}

const attestAll = async (market, oracles, votes) => {
  for (const [i, vote] of votes.entries()) await market.connect(oracles[i]).attest(vote);
};

describe("CampusMarket", function () {
  describe("staking (OPEN)", function () {
    it("records stakes per side and the pools", async function () {
      const { createMarket, alice, bob } = await loadFixture(deployFixture);
      const { market } = await createMarket();
      await expect(market.connect(alice).stakeInFavor({ value: 2n * ETH }))
        .to.emit(market, "StakePlaced").withArgs(alice.address, Outcome.IN_FAVOR, 2n * ETH);
      await expect(market.connect(bob).stakeAgainst({ value: ETH }))
        .to.emit(market, "StakePlaced").withArgs(bob.address, Outcome.AGAINST, ETH);
      await market.connect(alice).stakeAgainst({ value: ETH });
      expect(await market.stakesInFavor(alice.address)).to.equal(2n * ETH);
      expect(await market.stakesAgainst(alice.address)).to.equal(ETH);
      expect(await market.totalInFavor()).to.equal(2n * ETH);
      expect(await market.totalAgainst()).to.equal(2n * ETH);
      expect(await market.totalPool()).to.equal(4n * ETH);
      expect(await ethers.provider.getBalance(await market.getAddress())).to.equal(4n * ETH);
    });

    it("rejects zero stakes", async function () {
      const { createMarket, alice } = await loadFixture(deployFixture);
      const { market } = await createMarket();
      await expect(market.connect(alice).stakeInFavor()).to.be.revertedWith("Zero stake");
      await expect(market.connect(alice).stakeAgainst()).to.be.revertedWith("Zero stake");
    });

    it("the creator and the oracles cannot stake", async function () {
      const { createMarket, rep, oracles } = await loadFixture(deployFixture);
      const { market } = await createMarket();
      for (const signer of [rep, ...oracles]) {
        await expect(market.connect(signer).stakeInFavor({ value: ETH })).to.be.revertedWith("Creator/Oracles cannot stake");
        await expect(market.connect(signer).stakeAgainst({ value: ETH })).to.be.revertedWith("Creator/Oracles cannot stake");
      }
    });

    it("rejects stakes at or after the deadline even before closeMarket()", async function () {
      const { createMarket, alice } = await loadFixture(deployFixture);
      const { market, t } = await createMarket();
      await time.setNextBlockTimestamp(t.deadline);
      await expect(market.connect(alice).stakeInFavor({ value: ETH })).to.be.revertedWith("Deadline elapsed");
      await expect(market.connect(alice).stakeAgainst({ value: ETH })).to.be.revertedWith("Deadline elapsed");
    });

    it("rejects stakes once the market is closed", async function () {
      const { market, alice } = await loadFixture(pendingFixture);
      await expect(market.connect(alice).stakeInFavor({ value: ETH })).to.be.revertedWith("Market closed");
      await expect(market.connect(alice).stakeAgainst({ value: ETH })).to.be.revertedWith("Market closed");
    });
  });

  describe("closeMarket", function () {
    it("anyone can close after the deadline, only once", async function () {
      const { createMarket, outsider } = await loadFixture(deployFixture);
      const { market, t } = await createMarket();
      await expect(market.connect(outsider).closeMarket()).to.be.revertedWith("Deadline not passed");
      await time.increaseTo(t.deadline);
      await expect(market.connect(outsider).closeMarket()).to.emit(market, "MarketClosed");
      expect(await market.currentState()).to.equal(State.PENDING);
      await expect(market.closeMarket()).to.be.revertedWith("Not open");
    });
  });

  describe("attest (PENDING)", function () {
    it("only the committee can attest, once each", async function () {
      const { market, oracles, outsider } = await loadFixture(pendingFixture);
      await expect(market.connect(outsider).attest(true)).to.be.revertedWith("Not an authorized oracle");
      await expect(market.connect(oracles[0]).attest(true))
        .to.emit(market, "AttestSubmitted").withArgs(oracles[0].address, true);
      await expect(market.connect(oracles[0]).attest(false)).to.be.revertedWith("Already attested");
      expect(await market.hasAttested(oracles[0].address)).to.equal(true);
      expect(await market.oracleVotes(oracles[0].address)).to.equal(true);
    });

    it("rejects attestations outside the window", async function () {
      const f = await loadFixture(deployFixture);
      const { market, t } = await f.createMarket();
      await expect(market.connect(f.oracles[0]).attest(true)).to.be.revertedWith("Invalid state transition");
      await time.increaseTo(t.deadline);
      await market.closeMarket();
      await expect(market.connect(f.oracles[0]).attest(true)).to.be.revertedWith("Trial not ended");
      await time.increaseTo(t.resolutionDeadline);
      await expect(market.connect(f.oracles[0]).attest(true)).to.be.revertedWith("Resolution deadline passed");
    });

    it("two concordant votes in favor resolve IN_FAVOR", async function () {
      const { market, oracles } = await loadFixture(pendingFixture);
      await market.connect(oracles[0]).attest(true);
      await market.connect(oracles[1]).attest(false);
      await expect(market.connect(oracles[2]).attest(true))
        .to.emit(market, "MarketResolved").withArgs(Outcome.IN_FAVOR);
      expect(await market.currentState()).to.equal(State.RESOLVED);
      expect(await market.winningOutcome()).to.equal(Outcome.IN_FAVOR);
      expect(await market.countInFavor()).to.equal(2);
      expect(await market.countAgainst()).to.equal(1);
    });

    it("two concordant votes against resolve AGAINST", async function () {
      const { market, oracles } = await loadFixture(pendingFixture);
      await market.connect(oracles[0]).attest(false);
      await expect(market.connect(oracles[1]).attest(false))
        .to.emit(market, "MarketResolved").withArgs(Outcome.AGAINST);
      expect(await market.winningOutcome()).to.equal(Outcome.AGAINST);
      await expect(market.connect(oracles[2]).attest(true)).to.be.revertedWith("Invalid state transition");
    });

    for (const [side, vote, stake] of [["IN_FAVOR", true, "stakeAgainst"], ["AGAINST", false, "stakeInFavor"]]) {
      it(`a quorum on an empty side (${side}) cancels the market`, async function () {
        const f = await loadFixture(deployFixture);
        const { market, t } = await f.createMarket();
        await market.connect(f.alice)[stake]({ value: ETH });
        await time.increaseTo(t.deadline);
        await market.closeMarket();
        await time.increaseTo(t.trialEnd);
        await market.connect(f.oracles[0]).attest(vote);
        await expect(market.connect(f.oracles[1]).attest(vote))
          .to.emit(market, "MarketCancelled").withArgs("Empty winning pool");
        expect(await market.currentState()).to.equal(State.CANCELLED);
      });
    }
  });

  describe("voteCancel (PENDING)", function () {
    it("only the committee can vote, once each", async function () {
      const { market, oracles, outsider } = await loadFixture(pendingFixture);
      await expect(market.connect(outsider).voteCancel()).to.be.revertedWith("Not an authorized oracle");
      await expect(market.connect(oracles[0]).voteCancel())
        .to.emit(market, "CancelVoteSubmitted").withArgs(oracles[0].address, 1);
      await expect(market.connect(oracles[0]).voteCancel()).to.be.revertedWith("Already voted to cancel");
      expect(await market.hasVotedCancel(oracles[0].address)).to.equal(true);
      expect(await market.countCancelVotes()).to.equal(1);
      expect(await market.currentState()).to.equal(State.PENDING);
    });

    it("two votes out of three cancel the market and allow refunds", async function () {
      const { market, oracles, alice, bob } = await loadFixture(pendingFixture);
      await market.connect(oracles[0]).voteCancel();
      await expect(market.connect(oracles[1]).voteCancel())
        .to.emit(market, "CancelVoteSubmitted").withArgs(oracles[1].address, 2)
        .and.to.emit(market, "MarketCancelled").withArgs("Oracle quorum");
      expect(await market.currentState()).to.equal(State.CANCELLED);
      expect(await market.countCancelVotes()).to.equal(2);
      await expect(market.connect(oracles[2]).voteCancel()).to.be.revertedWith("Invalid state transition");
      await expect(market.connect(alice).claim()).to.changeEtherBalance(alice, 3n * ETH);
      await expect(market.connect(bob).claim()).to.changeEtherBalance(bob, ETH);
    });

    it("an oracle cannot both attest and vote to cancel", async function () {
      const { market, oracles } = await loadFixture(pendingFixture);
      await market.connect(oracles[0]).voteCancel();
      await expect(market.connect(oracles[0]).attest(true)).to.be.revertedWith("Already voted to cancel");
      await market.connect(oracles[1]).attest(true);
      await expect(market.connect(oracles[1]).voteCancel()).to.be.revertedWith("Already attested");
    });

    it("rejects votes outside PENDING", async function () {
      const f = await loadFixture(deployFixture);
      const { market } = await f.createMarket();
      await expect(market.connect(f.oracles[0]).voteCancel()).to.be.revertedWith("Invalid state transition");
      const p = await loadFixture(pendingFixture);
      await attestAll(p.market, p.oracles, [true, true]);
      await expect(p.market.connect(p.oracles[2]).voteCancel()).to.be.revertedWith("Invalid state transition");
    });
  });

  describe("cancelMarketDueToTimeout", function () {
    it("anyone can cancel strictly after the resolution deadline without quorum", async function () {
      const { market, t, oracles, outsider } = await loadFixture(pendingFixture);
      await market.connect(oracles[0]).attest(true);
      await time.setNextBlockTimestamp(t.resolutionDeadline);
      await expect(market.connect(outsider).cancelMarketDueToTimeout()).to.be.revertedWith("Resolution deadline not reached");
      await expect(market.connect(outsider).cancelMarketDueToTimeout())
        .to.emit(market, "MarketCancelled").withArgs("Resolution timeout expired");
      expect(await market.currentState()).to.equal(State.CANCELLED);
    });

    it("cannot cancel an open or resolved market", async function () {
      const f = await loadFixture(deployFixture);
      const { market } = await f.createMarket();
      await expect(market.cancelMarketDueToTimeout()).to.be.revertedWith("Invalid state transition");
      const p = await loadFixture(pendingFixture);
      await attestAll(p.market, p.oracles, [true, true]);
      await time.increaseTo(p.t.resolutionDeadline + 1);
      await expect(p.market.cancelMarketDueToTimeout()).to.be.revertedWith("Invalid state transition");
    });
  });

  describe("claim", function () {
    it("pays winners with the strategy and leaves only the dust", async function () {
      const { market, oracles, alice, bob, carol } = await loadFixture(pendingFixture);
      await attestAll(market, oracles, [true, true]);
      // pools: IN_FAVOR 4 ETH (alice 3, carol 1), AGAINST 1 ETH (bob), total 5 ETH
      await expect(market.connect(alice).claim()).to.changeEtherBalance(alice, (3n * ETH * 5n) / 4n);
      await expect(market.connect(carol).claim())
        .to.emit(market, "PayoutClaimed").withArgs(carol.address, (ETH * 5n) / 4n);
      await expect(market.connect(bob).claim()).to.be.revertedWith("No entitlement");
      await expect(market.connect(alice).claim()).to.be.revertedWith("Already claimed");
      expect(await market.hasClaimed(alice.address)).to.equal(true);
      expect(await ethers.provider.getBalance(await market.getAddress())).to.equal(0n);
    });

    it("pays the AGAINST side when it wins", async function () {
      const { market, oracles, alice, bob } = await loadFixture(pendingFixture);
      await attestAll(market, oracles, [false, false]);
      await expect(market.connect(bob).claim()).to.changeEtherBalance(bob, 5n * ETH);
      await expect(market.connect(alice).claim()).to.be.revertedWith("No entitlement");
    });

    it("refunds both sides of a cancelled market", async function () {
      const { market, t, alice, bob } = await loadFixture(pendingFixture);
      await time.increaseTo(t.resolutionDeadline + 1);
      await market.cancelMarketDueToTimeout();
      await expect(market.connect(alice).claim()).to.changeEtherBalance(alice, 3n * ETH);
      await expect(market.connect(bob).claim()).to.changeEtherBalance(bob, ETH);
    });

    it("refunds a user who staked on both sides", async function () {
      const f = await loadFixture(deployFixture);
      const { market, t } = await f.createMarket();
      await market.connect(f.alice).stakeInFavor({ value: ETH });
      await market.connect(f.alice).stakeAgainst({ value: 2n * ETH });
      await time.increaseTo(t.deadline);
      await market.closeMarket();
      await time.increaseTo(t.resolutionDeadline + 1);
      await market.cancelMarketDueToTimeout();
      await expect(market.connect(f.alice).claim()).to.changeEtherBalance(f.alice, 3n * ETH);
    });

    it("cannot claim before the market ends or without any stake", async function () {
      const { market, oracles, alice, outsider } = await loadFixture(pendingFixture);
      await expect(market.connect(alice).claim()).to.be.revertedWith("Market not resolved or cancelled");
      await attestAll(market, oracles, [true, true]);
      await expect(market.connect(outsider).claim()).to.be.revertedWith("No entitlement");
    });

    it("a recipient that rejects ether only blocks its own claim", async function () {
      const f = await loadFixture(deployFixture);
      const { market, t } = await f.createMarket();
      const attacker = await (await ethers.getContractFactory("ClaimAttacker")).deploy(await market.getAddress(), 0);
      await attacker.stake({ value: ETH });
      await market.connect(f.alice).stakeInFavor({ value: ETH });
      await time.increaseTo(t.deadline);
      await market.closeMarket();
      await time.increaseTo(t.trialEnd);
      await attestAll(market, f.oracles, [true, true]);
      await expect(attacker.claim()).to.be.revertedWith("Ether transfer failed");
      await expect(market.connect(f.alice).claim()).to.changeEtherBalance(f.alice, ETH);
    });

    it("re-entering claim() from the payment is blocked (CEI + ReentrancyGuard)", async function () {
      const f = await loadFixture(deployFixture);
      const { market, t } = await f.createMarket();
      const attacker = await (await ethers.getContractFactory("ClaimAttacker")).deploy(await market.getAddress(), 1);
      await attacker.stake({ value: ETH });
      await market.connect(f.alice).stakeInFavor({ value: ETH });
      await time.increaseTo(t.deadline);
      await market.closeMarket();
      await time.increaseTo(t.trialEnd);
      await attestAll(market, f.oracles, [true, true]);
      await expect(attacker.claim()).to.be.revertedWith("Ether transfer failed");
      expect(await ethers.provider.getBalance(await market.getAddress())).to.equal(2n * ETH);
    });
  });
});
