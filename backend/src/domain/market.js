// Market vocabulary shared by the API, the ingestion engine and the Keeper.
// The order of both lists is the order of the Solidity enums in CampusMarket.

/** CampusMarket.State. */
export const MARKET_STATES = Object.freeze(['OPEN', 'PENDING', 'RESOLVED', 'CANCELLED']);

/** CampusMarket.Outcome. */
export const OUTCOMES = Object.freeze(['IN_FAVOR', 'AGAINST']);

/** Target thresholds are basis points: 10000 = 100%. */
export const MAX_THRESHOLD_BPS = 10_000;

export const isMarketState = (value) => MARKET_STATES.includes(value);
