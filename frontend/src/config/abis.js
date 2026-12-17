// ABI interfaces for Smart Contracts

export const MARKET_FACTORY_ABI = [
  'function admin() view returns (address)',
  'function oracleRegistry(uint256) view returns (address)',
  'function isWhitelistedRepresentative(address) view returns (bool)',
  'function isWhitelistedStrategy(address) view returns (bool)',
  'function deployedMarkets(uint256) view returns (address)',
  'function getDeployedMarkets() view returns (address[])',
  'function getOracleRegistry() view returns (address[3])',
  'function setRepresentativeStatus(address rep, bool status)',
  'function createMarket(bytes32 metadataHash, address strategy, uint256 deadline, uint256 trialStart, uint256 trialEnd, uint256 resolutionDeadline) returns (address)',
  'event MarketCreated(address indexed marketAddress, address indexed creator, bytes32 metadataHash, address strategy, uint256 deadline, uint256 trialStart, uint256 trialEnd, uint256 resolutionDeadline, address[3] oracles)',
  'event RepresentativeStatusChanged(address indexed representative, bool status)',
  'event StrategyStatusChanged(address indexed strategy, bool status)',
  'event OracleRegistryUpdated(address[3] newOracles)'
];

export const CAMPUS_MARKET_ABI = [
  'function factory() view returns (address)',
  'function creator() view returns (address)',
  'function oracles(uint256) view returns (address)',
  'function metadataHash() view returns (bytes32)',
  'function deadline() view returns (uint256)',
  'function trialStart() view returns (uint256)',
  'function trialEnd() view returns (uint256)',
  'function resolutionDeadline() view returns (uint256)',
  'function payoutStrategy() view returns (address)',
  'function currentState() view returns (uint8)',
  'function winningOutcome() view returns (uint8)',
  'function totalInFavor() view returns (uint256)',
  'function totalAgainst() view returns (uint256)',
  'function totalPool() view returns (uint256)',
  'function stakesInFavor(address) view returns (uint256)',
  'function stakesAgainst(address) view returns (uint256)',
  'function hasClaimed(address) view returns (bool)',
  'function hasAttested(address) view returns (bool)',
  'function oracleVotes(address) view returns (bool)',
  'function countInFavor() view returns (uint8)',
  'function countAgainst() view returns (uint8)',
  'function hasVotedCancel(address) view returns (bool)',
  'function countCancelVotes() view returns (uint8)',
  'function stakeInFavor() payable',
  'function stakeAgainst() payable',
  'function closeMarket()',
  'function attest(bool isAboveThreshold)',
  'function voteCancel()',
  'function cancelMarketDueToTimeout()',
  'function claim()',
  'event StakePlaced(address indexed user, uint8 position, uint256 amount)',
  'event MarketClosed()',
  'event AttestSubmitted(address indexed oracle, bool isAboveThreshold)',
  'event CancelVoteSubmitted(address indexed oracle, uint8 voteCount)',
  'event MarketResolved(uint8 winningOutcome)',
  'event MarketCancelled(string reason)',
  'event PayoutClaimed(address indexed user, uint256 amount)'
];

export const STRATEGY_ABI = [
  'function payout(uint256 stake, uint256 winningPool, uint256 totalPool) view returns (uint256)'
];
