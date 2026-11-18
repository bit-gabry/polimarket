// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./interfaces/IPayoutStrategy.sol";

// Decentralized prediction market contract for campus initiatives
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


    address public immutable factory;

    address public immutable creator;

    address[3] public oracles;

    bytes32 public immutable metadataHash;

    uint256 public immutable deadline;

    uint256 public immutable trialStart;

    uint256 public immutable trialEnd;

    uint256 public immutable resolutionDeadline;

    IPayoutStrategy public immutable payoutStrategy;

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

    // Emitted when a participant places a stake
    event StakePlaced(address indexed user, Outcome position, uint256 amount);

    event MarketClosed();

    // Emitted when an oracle submits an attestation
    event AttestSubmitted(address indexed oracle, bool isAboveThreshold);

    // Emitted when the market reaches consensus and resolves
    event MarketResolved(Outcome winningOutcome);

    // Emitted when the market is cancelled
    event MarketCancelled(string reason);

    // Emitted when a participant claims their payout or refund
    event PayoutClaimed(address indexed user, uint256 amount);

    // Restricts function execution to authorized oracles
    modifier onlyOracle() {
        require(
            msg.sender == oracles[0] ||
            msg.sender == oracles[1] ||
            msg.sender == oracles[2],
            "Not an authorized oracle"
        );
        _;
    }

    // Enforces that the market is in a specific state
    modifier inState(State _state) {
        require(currentState == _state, "Invalid state transition");
        _;
    }

    // Initializes the CampusMarket with configuration parameters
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

    // Places a stake in favor of the proposal
    function stakeInFavor() external payable {
        require(currentState == State.OPEN, "Market closed");
        require(block.timestamp < deadline, "Deadline elapsed");
        require(msg.value > 0, "Zero stake");
        require(
            msg.sender != creator &&
            msg.sender != oracles[0] &&
            msg.sender != oracles[1] &&
            msg.sender != oracles[2],
            "Creator/Oracles cannot stake"
        );

        stakesInFavor[msg.sender] += msg.value;
        totalInFavor += msg.value;
        totalPool += msg.value;

        emit StakePlaced(msg.sender, Outcome.IN_FAVOR, msg.value);
    }

    // Places a stake against the proposal
    function stakeAgainst() external payable {
        require(currentState == State.OPEN, "Market closed");
        require(block.timestamp < deadline, "Deadline elapsed");
        require(msg.value > 0, "Zero stake");
        require(
            msg.sender != creator &&
            msg.sender != oracles[0] &&
            msg.sender != oracles[1] &&
            msg.sender != oracles[2],
            "Creator/Oracles cannot stake"
        );

        stakesAgainst[msg.sender] += msg.value;
        totalAgainst += msg.value;
        totalPool += msg.value;

        emit StakePlaced(msg.sender, Outcome.AGAINST, msg.value);
    }

    // Transitions market from OPEN to PENDING after the staking deadline
    function closeMarket() external {
        require(currentState == State.OPEN, "Not open");
        require(block.timestamp >= deadline, "Deadline not passed");

        currentState = State.PENDING;

        emit MarketClosed();
    }

    // Submits oracle attestation and evaluates 2-of-3 quorum
    function attest(bool isAboveThreshold) external onlyOracle inState(State.PENDING) {
        require(block.timestamp >= trialEnd, "Trial not ended");
        require(block.timestamp < resolutionDeadline, "Resolution deadline passed");
        require(!hasAttested[msg.sender], "Already attested");

        hasAttested[msg.sender] = true;
        oracleVotes[msg.sender] = isAboveThreshold;

        if (isAboveThreshold) {
            countInFavor++;
            if (countInFavor == 2) {
                if (totalInFavor == 0) {
                    currentState = State.CANCELLED;
                    emit MarketCancelled("Empty winning pool");
                } else {
                    winningOutcome = Outcome.IN_FAVOR;
                    currentState = State.RESOLVED;
                    emit MarketResolved(Outcome.IN_FAVOR);
                }
            }
        } else {
            countAgainst++;
            if (countAgainst == 2) {
                if (totalAgainst == 0) {
                    currentState = State.CANCELLED;
                    emit MarketCancelled("Empty winning pool");
                } else {
                    winningOutcome = Outcome.AGAINST;
                    currentState = State.RESOLVED;
                    emit MarketResolved(Outcome.AGAINST);
                }
            }
        }

        emit AttestSubmitted(msg.sender, isAboveThreshold);
    }

    // Cancels market if oracles fail to reach quorum before resolution deadline
    function cancelMarketDueToTimeout() external inState(State.PENDING) {
        require(block.timestamp > resolutionDeadline, "Resolution deadline not reached");

        currentState = State.CANCELLED;

        emit MarketCancelled("Resolution timeout expired");
    }

    // Claims winning payout or stake refund following CEI pattern
    function claim() external nonReentrant {
        require(
            currentState == State.RESOLVED || currentState == State.CANCELLED,
            "Market not resolved or cancelled"
        );
        require(!hasClaimed[msg.sender], "Already claimed");

        uint256 entitlement;

        if (currentState == State.CANCELLED) {
            entitlement = stakesInFavor[msg.sender] + stakesAgainst[msg.sender];
        } else if (currentState == State.RESOLVED) {
            if (winningOutcome == Outcome.IN_FAVOR) {
                entitlement = stakesInFavor[msg.sender] > 0
                    ? payoutStrategy.payout(stakesInFavor[msg.sender], totalInFavor, totalPool)
                    : 0;
            } else {
                entitlement = stakesAgainst[msg.sender] > 0
                    ? payoutStrategy.payout(stakesAgainst[msg.sender], totalAgainst, totalPool)
                    : 0;
            }
        }

        require(entitlement > 0, "No entitlement");

        hasClaimed[msg.sender] = true;

        (bool sent, ) = payable(msg.sender).call{value: entitlement}("");
        require(sent, "Ether transfer failed");

        emit PayoutClaimed(msg.sender, entitlement);
    }

    // Returns the list of all 3 authorized oracles
    function getOracles() external view returns (address[3] memory) {
        return oracles;
    }
}
