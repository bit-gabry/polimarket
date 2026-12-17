import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MARKET_STATES, MARKET_OUTCOMES } from '../../src/config/constants.js';
import {
  getPairedWallet,
  positionSummary,
  hasEntitlement,
  splitPositionsByStatus,
  resolveClosedPositionDisplay,
} from '../../src/domain/portfolio.js';
import {
  computeMarketOdds,
  parseStakeAmount,
  estimateStakePayout,
  filterAndSortMarkets,
  computeCatalogStats,
  resolveMarketStateBadge,
  resolveUserMarketPosition,
} from '../../src/domain/market.js';
import { proposalMetadataHash, validateMarketSchedule } from '../../src/domain/proposal.js';
import { buildProbabilityHistory } from '../../src/utils/marketHistory.js';

describe('portfolio domain helpers', () => {
  it('extracts paired wallet in camelCase or snake_case', () => {
    assert.equal(getPairedWallet({ walletAddress: '0xabc' }), '0xabc');
    assert.equal(getPairedWallet({ wallet_address: '0xdef' }), '0xdef');
    assert.equal(getPairedWallet(null), '');
  });

  it('summarizes single-sided and mixed positions', () => {
    assert.deepEqual(
      positionSummary({ stakedInFavor: '100', stakedAgainst: '0' }),
      { side: 'yes', amount: '100', label: 'Yes', variant: 'open' }
    );
    assert.deepEqual(
      positionSummary({ stakedInFavor: '0', stakedAgainst: '250' }),
      { side: 'no', amount: '250', label: 'No', variant: 'resolved-no' }
    );
    assert.deepEqual(
      positionSummary({ stakedInFavor: '100', stakedAgainst: '250' }),
      { side: 'both', amount: '350', label: 'Mixed', variant: 'cat' }
    );
  });

  it('computes claim entitlement for RESOLVED and CANCELLED markets', () => {
    assert.equal(
      hasEntitlement({
        state: MARKET_STATES.OPEN,
        stakedInFavor: '100',
        stakedAgainst: '0',
      }),
      false
    );
    assert.equal(
      hasEntitlement({
        state: MARKET_STATES.RESOLVED,
        winningOutcome: MARKET_OUTCOMES.IN_FAVOR,
        stakedInFavor: '100',
        stakedAgainst: '0',
      }),
      true
    );
    assert.equal(
      hasEntitlement({
        state: MARKET_STATES.RESOLVED,
        winningOutcome: MARKET_OUTCOMES.IN_FAVOR,
        stakedInFavor: '0',
        stakedAgainst: '100',
      }),
      false
    );
    assert.equal(
      hasEntitlement({
        state: MARKET_STATES.CANCELLED,
        stakedInFavor: '0',
        stakedAgainst: '100',
      }),
      true
    );
    assert.equal(
      hasEntitlement({
        state: MARKET_STATES.CANCELLED,
        stakedInFavor: '0',
        stakedAgainst: '0',
      }),
      false
    );
  });

  it('splits positions and resolves cancelled refund display fallback', () => {
    const { activePositions, closedPositions } = splitPositionsByStatus([
      { marketId: 1, state: MARKET_STATES.OPEN },
      { marketId: 2, state: MARKET_STATES.PENDING },
      { marketId: 3, state: MARKET_STATES.RESOLVED },
      { marketId: 4, state: MARKET_STATES.CANCELLED },
    ]);
    assert.deepEqual(activePositions.map((p) => p.marketId), [1, 2]);
    assert.deepEqual(closedPositions.map((p) => p.marketId), [3, 4]);

    const cancelledDisplay = resolveClosedPositionDisplay(
      {
        marketId: 4,
        state: MARKET_STATES.CANCELLED,
        stakedInFavor: '1000',
        stakedAgainst: '500',
      },
      {},
      [{ type: 'STAKE', marketId: 4, txHash: '0xstakehash' }]
    );
    assert.equal(cancelledDisplay.isCancelled, true);
    assert.equal(cancelledDisplay.amount, '1500');
    assert.equal(cancelledDisplay.txHash, '0xstakehash');
  });
});

describe('market domain helpers', () => {
  it('shows the winning outcome in resolved badges', () => {
    assert.deepEqual(resolveMarketStateBadge(MARKET_STATES.OPEN), {
      label: 'Open',
      variant: 'open',
    });
    assert.deepEqual(
      resolveMarketStateBadge(MARKET_STATES.RESOLVED, MARKET_OUTCOMES.IN_FAVOR),
      { label: 'Resolved (Yes)', variant: 'resolved' }
    );
    assert.deepEqual(
      resolveMarketStateBadge(MARKET_STATES.RESOLVED, MARKET_OUTCOMES.AGAINST),
      { label: 'Resolved (No)', variant: 'resolved-no' }
    );
    assert.deepEqual(resolveMarketStateBadge(MARKET_STATES.RESOLVED), {
      label: 'Resolved',
      variant: 'resolved',
    });
  });

  it('computes a user position, loss and claimable payout on a resolved market', () => {
    const wallet = '0xAbC';
    const market = {
      state: MARKET_STATES.RESOLVED,
      winningOutcome: MARKET_OUTCOMES.AGAINST,
      totalInFavor: '3000000000000000000',
      totalAgainst: '1000000000000000000',
      totalPool: '4000000000000000000',
    };
    const stakes = [
      { userAddress: '0xabc', outcome: MARKET_OUTCOMES.IN_FAVOR, amount: '1000000000000000000', txHash: '0xtx1', blockTime: '2026-12-17T08:30:00Z' },
      { userAddress: '0xabc', outcome: MARKET_OUTCOMES.AGAINST, amount: '500000000000000000', txHash: '0xtx2', blockTime: '2026-12-17T08:31:00Z' },
      { userAddress: '0xdef', outcome: MARKET_OUTCOMES.AGAINST, amount: '500000000000000000' },
    ];

    const position = resolveUserMarketPosition(market, stakes, wallet);
    assert.equal(position.hasStake, true);
    assert.equal(position.total, '1500000000000000000');
    assert.equal(position.stakedInFavor, '1000000000000000000');
    assert.equal(position.stakedAgainst, '500000000000000000');
    assert.deepEqual(position.userStakes, [
      {
        outcome: MARKET_OUTCOMES.IN_FAVOR,
        amount: '1000000000000000000',
        txHash: '0xtx1',
        blockTime: '2026-12-17T08:30:00Z',
      },
      {
        outcome: MARKET_OUTCOMES.AGAINST,
        amount: '500000000000000000',
        txHash: '0xtx2',
        blockTime: '2026-12-17T08:31:00Z',
      },
    ]);
    assert.equal(position.losingStake, '1000000000000000000');
    assert.equal(position.hasWinningStake, true);
    assert.equal(position.expectedPayout, '2000000000000000000');
    assert.equal(position.claimableAmount, '2000000000000000000');
    assert.equal(position.isResolved, true);
    assert.equal(position.isCancelled, false);
  });

  it('reports a losing position with no claimable amount', () => {
    const position = resolveUserMarketPosition(
      {
        state: MARKET_STATES.RESOLVED,
        winningOutcome: MARKET_OUTCOMES.IN_FAVOR,
        totalInFavor: '2000000000000000000',
        totalAgainst: '1000000000000000000',
        totalPool: '3000000000000000000',
      },
      [{ userAddress: '0xabc', outcome: MARKET_OUTCOMES.AGAINST, amount: '1000000000000000000' }],
      '0xABC'
    );
    assert.equal(position.hasStake, true);
    assert.equal(position.losingStake, '1000000000000000000');
    assert.equal(position.hasWinningStake, false);
    assert.equal(position.expectedPayout, '0');
    assert.equal(position.claimableAmount, '0');
  });

  it('refunds the full stake on a cancelled market', () => {
    const position = resolveUserMarketPosition(
      {
        state: MARKET_STATES.CANCELLED,
        winningOutcome: null,
        totalInFavor: '100',
        totalAgainst: '250',
        totalPool: '350',
      },
      [
        { userAddress: '0xabc', outcome: MARKET_OUTCOMES.IN_FAVOR, amount: '100' },
        { userAddress: '0xabc', outcome: MARKET_OUTCOMES.AGAINST, amount: '250' },
      ],
      '0xabc'
    );
    assert.equal(position.total, '350');
    assert.equal(position.claimableAmount, '350');
    assert.equal(position.hasWinningStake, false);
    assert.equal(position.isCancelled, true);
  });

  it('ignores stakes from other wallets and handles empty input', () => {
    const position = resolveUserMarketPosition(
      { state: MARKET_STATES.RESOLVED, winningOutcome: MARKET_OUTCOMES.IN_FAVOR },
      [{ userAddress: '0xdef', outcome: MARKET_OUTCOMES.IN_FAVOR, amount: '100' }],
      '0xabc'
    );
    assert.equal(position.hasStake, false);
    assert.equal(position.total, '0');
    assert.deepEqual(position.userStakes, []);
    assert.equal(position.expectedPayout, '0');
    assert.equal(resolveUserMarketPosition(null, null, '').hasStake, false);
  });

  it('computes odds and payout estimates accurately', () => {
    const empty = computeMarketOdds({ totalInFavor: '0', totalAgainst: '0', totalPool: '0' });
    assert.equal(empty.pctYes, 50);
    assert.equal(empty.pctNo, 50);
    assert.equal(empty.multYes, '-');

    const skewed = computeMarketOdds({
      totalInFavor: '3000000000000000000',
      totalAgainst: '1000000000000000000',
      totalPool: '4000000000000000000',
    });
    assert.equal(skewed.pctYes, 75);
    assert.equal(skewed.pctNo, 25);
    assert.equal(skewed.multYes, '1.33x');
    assert.equal(skewed.multNo, '4.00x');

    assert.equal(parseStakeAmount('0,25'), 0.25);
    const est = estimateStakePayout({ winPoolEth: 1, totalPoolEth: 3, amountEth: '1' });
    assert.equal(est.estPayout, 2);
    assert.equal(est.netProfit, 1);
  });

  it('filters, sorts, and aggregates catalog stats', () => {
    const markets = [
      {
        id: 1,
        title: 'Aule studio ArCoD',
        description: 'Apertura serale',
        category: 'studio',
        state: MARKET_STATES.OPEN,
        totalInFavor: '100',
        totalPool: '200',
        participants: 4,
        deadline: '2026-12-30T10:00:00Z',
      },
      {
        id: 2,
        title: 'Navetta campus',
        description: 'Orari serali',
        category: 'trasporti',
        state: MARKET_STATES.RESOLVED,
        totalInFavor: '400',
        totalPool: '500',
        participants: 9,
        deadline: '2026-12-20T10:00:00Z',
      },
    ];

    assert.equal(
      filterAndSortMarkets(markets, { category: 'studio' }).length,
      1
    );
    assert.equal(
      filterAndSortMarkets(markets, { searchQuery: 'serali' }).length,
      1
    );
    assert.deepEqual(
      filterAndSortMarkets(markets, { sortBy: 'probability' }).map((m) => m.id),
      [2, 1]
    );
    assert.deepEqual(
      filterAndSortMarkets(markets, { sortBy: 'closing' }).map((m) => m.id),
      [1, 2]
    );

    const stats = computeCatalogStats(markets);
    assert.equal(stats.totalVolumeWei, 700n);
    assert.equal(stats.openCount, 1);
    assert.equal(stats.totalParticipants, 13);
    assert.equal(stats.categoryCounts.tutti, 2);
    assert.equal(stats.categoryCounts.studio, 1);
  });
});

describe('proposal & history domain helpers', () => {
  it('computes canonical Keccak-256 metadata hash matching backend', () => {
    const expected = '0xcfc7df3af4e9cb46606e01b51ad5ccf7f3f9c41bdcbe4dd99c1b7a62c655325f';
    assert.equal(
      proposalMetadataHash({
        title: '  Aula studio aperta ',
        description: 'Fino a mezzanotte\n',
        targetThreshold: '7000',
      }),
      expected
    );
  });

  it('validates chronological order of proposal dates', () => {
    const now = new Date('2026-12-01T10:00:00Z').getTime();
    const ok = validateMarketSchedule(
      {
        deadline: '2026-12-02T10:00:00Z',
        trialStart: '2026-12-03T10:00:00Z',
        trialEnd: '2026-12-10T10:00:00Z',
        resolutionDeadline: '2026-12-12T10:00:00Z',
      },
      now
    );
    assert.equal(ok.valid, true);

    const badPast = validateMarketSchedule(
      {
        deadline: '2026-11-30T10:00:00Z',
        trialStart: '2026-12-03T10:00:00Z',
        trialEnd: '2026-12-10T10:00:00Z',
        resolutionDeadline: '2026-12-12T10:00:00Z',
      },
      now
    );
    assert.equal(badPast.valid, false);

    const badOrder = validateMarketSchedule(
      {
        deadline: '2026-12-05T10:00:00Z',
        trialStart: '2026-12-04T10:00:00Z',
        trialEnd: '2026-12-10T10:00:00Z',
        resolutionDeadline: '2026-12-12T10:00:00Z',
      },
      now
    );
    assert.equal(badOrder.valid, false);
  });

  it('reconstructs probability history from unsorted confirmed stakes', () => {
    const now = new Date('2026-12-10T12:00:00Z').getTime();
    const pts = buildProbabilityHistory(
      [
        { outcome: 'AGAINST', amount: '100', blockTime: '2026-12-10T11:00:00Z' },
        { outcome: 'IN_FAVOR', amount: '300', blockTime: '2026-12-10T10:00:00Z' },
      ],
      '6H',
      now
    );
    assert.equal(pts[0].v, 50);
    assert.equal(pts[1].v, 100);
    assert.equal(pts[2].v, 75);
    assert.equal(pts.at(-1).t, now);
    assert.equal(pts.at(-1).v, 75);
  });
});
