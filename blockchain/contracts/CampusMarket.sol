// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./interfaces/IPayoutStrategy.sol";

/// @title CampusMarket
/// @notice Prediction market on the outcome of a single campus policy trial.
/// @dev Lifecycle (State pattern): OPEN -> PENDING -> RESOLVED | CANCELLED.
///      Payouts are delegated to an IPayoutStrategy (Strategy pattern) and
///      withdrawn by each participant with claim() (Pull Payment + CEI).
contract CampusMarket is ReentrancyGuard {
    enum State {
        OPEN,
        PENDING,
        RESOLVED,
        CANCELLED
    }

    enum Outcome {
        IN_FAVOR,
        AGAINST
    }

    /// @notice Concordant attestations needed to resolve the market (2 of 3).
    uint8 private constant QUORUM = 2;

    // ---------------------------------------------------------------------
    // Configuration, fixed at deployment
    // ---------------------------------------------------------------------

    address public immutable factory;
    address public immutable creator;
    address[3] public oracles;
    bytes32 public immutable metadataHash;
    uint256 public immutable deadline;
    uint256 public immutable trialStart;
    uint256 public immutable trialEnd;
    uint256 public immutable resolutionDeadline;
    IPayoutStrategy public immutable payoutStrategy;

    // ---------------------------------------------------------------------
    // Market state
    // ---------------------------------------------------------------------

    State public currentState;
    Outcome public winningOutcome;

    uint256 public totalInFavor;
    uint256 public totalAgainst;
    uint256 public totalPool;

    mapping(address => uint256) public stakesInFavor;
    mapping(address => uint256) public stakesAgainst;
    mapping(address => bool) public hasClaimed;

    mapping(address => bool) public hasAttested;
    mapping(address => bool) public oracleVotes;
    uint8 public countInFavor;
    uint8 public countAgainst;

    mapping(address => bool) public hasVotedCancel;
    uint8 public countCancelVotes;

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------

    /// @notice A participant placed a stake on one side.
    event StakePlaced(address indexed user, Outcome position, uint256 amount);

    /// @notice The staking window ended: the market moved to PENDING.
    event MarketClosed();

    /// @notice An oracle submitted its attestation.
    event AttestSubmitted(address indexed oracle, bool isAboveThreshold);

    /// @notice The oracles reached quorum on a non-empty winning side.
    event MarketResolved(Outcome winningOutcome);

    /// @notice An oracle voted to cancel the market.
    event CancelVoteSubmitted(address indexed oracle, uint8 voteCount);

    /// @notice The market was cancelled: every stake can be refunded.
    event MarketCancelled(string reason);

    /// @notice A participant withdrew a payout or a refund.
    event PayoutClaimed(address indexed user, uint256 amount);

    // ---------------------------------------------------------------------
    // Modifiers
    // ---------------------------------------------------------------------

    /// @dev Restricts a function to the three oracles of this market.
    modifier onlyOracle() {
        require(_isOracle(msg.sender), "Not an authorized oracle");
        _;
    }

    /// @dev Restricts a function to a given lifecycle state.
    modifier inState(State _state) {
        require(currentState == _state, "Invalid state transition");
        _;
    }

    constructor(
        address _creator,
        address[3] memory _oracles,
        bytes32 _metadataHash,
        uint256 _deadline,
        uint256 _trialStart,
        uint256 _trialEnd,
        uint256 _resolutionDeadline,
        address _strategy
    ) {
        factory = msg.sender;
        creator = _creator;
        oracles = _oracles;
        metadataHash = _metadataHash;
        deadline = _deadline;
        trialStart = _trialStart;
        trialEnd = _trialEnd;
        resolutionDeadline = _resolutionDeadline;
        payoutStrategy = IPayoutStrategy(_strategy);
        currentState = State.OPEN;
    }

    // ---------------------------------------------------------------------
    // OPEN: staking
    // ---------------------------------------------------------------------

    /// @notice Stakes msg.value on the proposal reaching its target.
    function stakeInFavor() external payable {
        _stake(Outcome.IN_FAVOR);
    }

    /// @notice Stakes msg.value on the proposal missing its target.
    function stakeAgainst() external payable {
        _stake(Outcome.AGAINST);
    }

    /// @notice Moves the market from OPEN to PENDING once the deadline has
    ///         passed. Anyone can call it (the off-chain Keeper does).
    function closeMarket() external {
        require(currentState == State.OPEN, "Not open");
        require(block.timestamp >= deadline, "Deadline not passed");

        currentState = State.PENDING;

        emit MarketClosed();
    }

    // ---------------------------------------------------------------------
    // PENDING: attestation and timeout
    // ---------------------------------------------------------------------

    /// @notice Records an oracle vote after the trial and resolves the market
    ///         as soon as one side reaches the 2-of-3 quorum.
    /// @param isAboveThreshold true if the trial reached its target.
    function attest(bool isAboveThreshold) external onlyOracle inState(State.PENDING) {
        require(block.timestamp >= trialEnd, "Trial not ended");
        require(block.timestamp < resolutionDeadline, "Resolution deadline passed");
        require(!hasAttested[msg.sender], "Already attested");
        require(!hasVotedCancel[msg.sender], "Already voted to cancel");

        hasAttested[msg.sender] = true;
        oracleVotes[msg.sender] = isAboveThreshold;

        if (isAboveThreshold) {
            countInFavor++;
            if (countInFavor == QUORUM) _resolve(Outcome.IN_FAVOR, totalInFavor);
        } else {
            countAgainst++;
            if (countAgainst == QUORUM) _resolve(Outcome.AGAINST, totalAgainst);
        }

        emit AttestSubmitted(msg.sender, isAboveThreshold);
    }

    /// @notice Records an oracle vote to cancel the market and cancels it as
    ///         soon as 2 of 3 oracles vote to cancel. An oracle can either
    ///         attest or vote to cancel, not both.
    function voteCancel() external onlyOracle inState(State.PENDING) {
        require(!hasVotedCancel[msg.sender], "Already voted to cancel");
        require(!hasAttested[msg.sender], "Already attested");

        hasVotedCancel[msg.sender] = true;
        countCancelVotes++;

        emit CancelVoteSubmitted(msg.sender, countCancelVotes);

        if (countCancelVotes == QUORUM) _cancel("Oracle quorum");
    }

    /// @notice Cancels the market when the oracles did not reach quorum
    ///         before the resolution deadline. Anyone can call it.
    function cancelMarketDueToTimeout() external inState(State.PENDING) {
        require(block.timestamp > resolutionDeadline, "Resolution deadline not reached");

        _cancel("Resolution timeout expired");
    }

    // ---------------------------------------------------------------------
    // RESOLVED / CANCELLED: withdrawals
    // ---------------------------------------------------------------------

    /// @notice Withdraws the caller's payout (RESOLVED) or refund (CANCELLED).
    /// @dev Checks-Effects-Interactions plus ReentrancyGuard.
    function claim() external nonReentrant {
        require(
            currentState == State.RESOLVED || currentState == State.CANCELLED,
            "Market not resolved or cancelled"
        );
        require(!hasClaimed[msg.sender], "Already claimed");

        uint256 entitlement = _entitlement(msg.sender);
        require(entitlement > 0, "No entitlement");

        hasClaimed[msg.sender] = true;

        (bool sent, ) = payable(msg.sender).call{value: entitlement}("");
        require(sent, "Ether transfer failed");

        emit PayoutClaimed(msg.sender, entitlement);
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    /// @notice Returns the three oracles of this market.
    function getOracles() external view returns (address[3] memory) {
        return oracles;
    }

    // ---------------------------------------------------------------------
    // Internal helpers
    // ---------------------------------------------------------------------

    /// @dev Shared body of stakeInFavor() and stakeAgainst().
    function _stake(Outcome position) private {
        require(currentState == State.OPEN, "Market closed");
        require(block.timestamp < deadline, "Deadline elapsed");
        require(msg.value > 0, "Zero stake");
        require(msg.sender != creator && !_isOracle(msg.sender), "Creator/Oracles cannot stake");

        if (position == Outcome.IN_FAVOR) {
            stakesInFavor[msg.sender] += msg.value;
            totalInFavor += msg.value;
        } else {
            stakesAgainst[msg.sender] += msg.value;
            totalAgainst += msg.value;
        }
        totalPool += msg.value;

        emit StakePlaced(msg.sender, position, msg.value);
    }

    /// @dev Closes the market on a quorum. An empty winning side would leave
    ///      nobody to pay, so the market is cancelled and every stake refunded.
    function _resolve(Outcome outcome, uint256 winningPool) private {
        if (winningPool == 0) {
            _cancel("Empty winning pool");
            return;
        }
        winningOutcome = outcome;
        currentState = State.RESOLVED;
        emit MarketResolved(outcome);
    }

    function _cancel(string memory reason) private {
        currentState = State.CANCELLED;
        emit MarketCancelled(reason);
    }

    /// @dev Amount owed to `user`: the whole stake if the market was cancelled,
    ///      the strategy payout on the winning stake if it was resolved.
    function _entitlement(address user) private view returns (uint256) {
        if (currentState == State.CANCELLED) {
            return stakesInFavor[user] + stakesAgainst[user];
        }
        uint256 winningStake;
        uint256 winningPool;
        if (winningOutcome == Outcome.IN_FAVOR) {
            winningStake = stakesInFavor[user];
            winningPool = totalInFavor;
        } else {
            winningStake = stakesAgainst[user];
            winningPool = totalAgainst;
        }
        return winningStake > 0 ? payoutStrategy.payout(winningStake, winningPool, totalPool) : 0;
    }

    function _isOracle(address account) private view returns (bool) {
        return account == oracles[0] || account == oracles[1] || account == oracles[2];
    }
}
