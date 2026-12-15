// Pure domain helpers for market odds, payout estimation, catalog filtering, and stats.

import { MARKET_STATES } from '../config/constants.js';
import { CATEGORIES } from '../config/categories.js';
import { formatWeiToEth, formatOddsMultiplier } from '../utils/formatters.js';

export function computeMarketOdds(market) {
  const totalInFavor = market?.totalInFavor || '0';
  const totalAgainst = market?.totalAgainst || '0';
  const totalPool = market?.totalPool || '0';

  const favorEth = parseFloat(formatWeiToEth(totalInFavor)) || 0;
  const againstEth = parseFloat(formatWeiToEth(totalAgainst)) || 0;
  const totalEth = favorEth + againstEth;
  const pctYes = totalEth > 0 ? Math.round((favorEth / totalEth) * 100) : 50;

  return {
    favorEth,
    againstEth,
    totalEth,
    pctYes,
    pctNo: 100 - pctYes,
    multYes: formatOddsMultiplier(totalInFavor, totalPool),
    multNo: formatOddsMultiplier(totalAgainst, totalPool),
  };
}

export function parseStakeAmount(rawAmount) {
  return parseFloat(String(rawAmount ?? '').replace(',', '.')) || 0;
}

export function estimateStakePayout({ winPoolEth, totalPoolEth, amountEth }) {
  const amt = typeof amountEth === 'number' ? amountEth : parseStakeAmount(amountEth);
  const estPayout =
    amt > 0 && winPoolEth > 0
      ? (amt * (totalPoolEth + amt)) / (winPoolEth + amt)
      : amt;
  const netProfit = Math.max(0, estPayout - amt);
  return { amount: amt, estPayout, netProfit };
}

export function filterAndSortMarkets(
  markets,
  { category = 'tutti', status = 'ALL', searchQuery = '', sortBy = 'liquidity' } = {}
) {
  const query = String(searchQuery || '').toLowerCase();

  const filtered = markets.filter((m) => {
    const catMatch = category === 'tutti' || (m.category || '').toLowerCase() === category;
    const statusMatch = status === 'ALL' || m.state === status;
    const searchMatch =
      !query ||
      (m.title || '').toLowerCase().includes(query) ||
      (m.description || '').toLowerCase().includes(query);
    return catMatch && statusMatch && searchMatch;
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'probability') {
      const aFav = Number(a.totalInFavor || 0) / Math.max(1, Number(a.totalPool || 1));
      const bFav = Number(b.totalInFavor || 0) / Math.max(1, Number(b.totalPool || 1));
      return bFav - aFav;
    }
    if (sortBy === 'closing') {
      const aTime = a.state === MARKET_STATES.OPEN ? new Date(a.deadline).getTime() : Infinity;
      const bTime = b.state === MARKET_STATES.OPEN ? new Date(b.deadline).getTime() : Infinity;
      return aTime - bTime;
    }
    return Number(b.totalPool || 0) - Number(a.totalPool || 0);
  });
}

export function computeCatalogStats(markets) {
  const totalVolumeWei = markets.reduce((sum, m) => sum + BigInt(m.totalPool || 0), 0n);
  const openCount = markets.filter((m) => m.state === MARKET_STATES.OPEN).length;
  const totalParticipants = markets.reduce((sum, m) => sum + (Number(m.participants) || 0), 0);

  const categoryCounts = {};
  for (const cat of CATEGORIES) {
    categoryCounts[cat] =
      cat === 'tutti'
        ? markets.length
        : markets.filter((m) => (m.category || '').toLowerCase() === cat).length;
  }

  return {
    totalVolumeWei,
    openCount,
    totalParticipants,
    categoryCounts,
  };
}
