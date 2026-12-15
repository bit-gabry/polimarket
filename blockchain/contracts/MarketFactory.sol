// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./CampusMarket.sol";

/// @title MarketFactory
/// @notice Deploys CampusMarket instances (Factory pattern) and keeps the
///         access-control lists: whitelisted representatives, allowlisted
///         payout strategies and the oracle committee assigned to new markets.
contract MarketFactory {
    /// @notice Deployer of the factory; manages strategies and the committee.
    address public immutable admin;

    /// @notice Representatives allowed to create markets.
    mapping(address => bool) public isWhitelistedRepresentative;

    /// @notice Payout strategies that new markets may use.
    mapping(address => bool) public isWhitelistedStrategy;

    /// @notice Oracle committee copied into every new market.
    address[3] public oracleRegistry;

    /// @notice Addresses of all markets deployed by this factory.
    address[] public deployedMarkets;

    /// @notice A new CampusMarket was deployed.
    event MarketCreated(
        address indexed marketAddress,
        address indexed creator,
        bytes32 metadataHash,
        address strategy,
        uint256 deadline,
        uint256 trialStart,
        uint256 trialEnd,
        uint256 resolutionDeadline,
        address[3] oracles
    );

    event RepresentativeStatusChanged(address indexed representative, bool status);
    event StrategyStatusChanged(address indexed strategy, bool status);
    event OracleRegistryUpdated(address[3] newOracles);

    modifier onlyAdmin() {
        require(msg.sender == admin, "Only admin");
        _;
    }

    modifier onlyAdminOrOracle() {
        require(msg.sender == admin || _isRegisteredOracle(msg.sender), "Only admin or oracle");
        _;
    }

    /// @param _oracles Initial oracle committee.
    constructor(address[3] memory _oracles) {
        admin = msg.sender;
        oracleRegistry = _oracles;
    }

    // ---------------------------------------------------------------------
    // Access-control lists
    // ---------------------------------------------------------------------

    /// @notice Adds or removes a representative. The admin and the oracle
    ///         committee can both approve representatives.
    function setRepresentativeStatus(address rep, bool status) external onlyAdminOrOracle {
        isWhitelistedRepresentative[rep] = status;
        emit RepresentativeStatusChanged(rep, status);
    }

    /// @notice Allows or forbids a payout strategy for new markets.
    function setStrategyStatus(address strategy, bool status) external onlyAdmin {
        isWhitelistedStrategy[strategy] = status;
        emit StrategyStatusChanged(strategy, status);
    }

    /// @notice Replaces the oracle committee. Markets already deployed keep
    ///         the committee they were created with.
    function setOracleRegistry(address[3] memory _newOracles) external onlyAdmin {
        oracleRegistry = _newOracles;
        emit OracleRegistryUpdated(_newOracles);
    }

    // ---------------------------------------------------------------------
    // Market creation
    // ---------------------------------------------------------------------

    /// @notice Deploys a new market after validating the caller and its timeline.
    /// @param metadataHash keccak256 of the off-chain proposal metadata.
    /// @param strategy Allowlisted IPayoutStrategy used for payouts.
    /// @param deadline End of staking; must not be after trialStart.
    /// @param trialStart Start of the policy trial.
    /// @param trialEnd End of the trial; oracles attest from here.
    /// @param resolutionDeadline Last moment for attestations.
    /// @return marketAddress Address of the deployed CampusMarket.
    function createMarket(
        bytes32 metadataHash,
        address strategy,
        uint256 deadline,
        uint256 trialStart,
        uint256 trialEnd,
        uint256 resolutionDeadline
    ) external returns (address marketAddress) {
        require(isWhitelistedRepresentative[msg.sender], "Not a whitelisted representative");
        require(isWhitelistedStrategy[strategy], "Strategy not allowlisted");
        require(deadline <= trialStart && trialStart < trialEnd, "Invalid trial timeline");
        require(resolutionDeadline > trialEnd, "Resolution deadline must be after trial end");
        require(!_isRegisteredOracle(msg.sender), "Creator cannot be an oracle");

        CampusMarket market = new CampusMarket(
            msg.sender,
            oracleRegistry,
            metadataHash,
            deadline,
            trialStart,
            trialEnd,
            resolutionDeadline,
            strategy
        );

        marketAddress = address(market);
        deployedMarkets.push(marketAddress);

        emit MarketCreated(
            marketAddress,
            msg.sender,
            metadataHash,
            strategy,
            deadline,
            trialStart,
            trialEnd,
            resolutionDeadline,
            oracleRegistry
        );
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    function getDeployedMarkets() external view returns (address[] memory) {
        return deployedMarkets;
    }

    function getOracleRegistry() external view returns (address[3] memory) {
        return oracleRegistry;
    }

    function _isRegisteredOracle(address account) private view returns (bool) {
        return account == oracleRegistry[0] || account == oracleRegistry[1] || account == oracleRegistry[2];
    }
}
