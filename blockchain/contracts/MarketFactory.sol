// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./CampusMarket.sol";

// Factory contract responsible for deploying and managing CampusMarket instances
contract MarketFactory {
    // Address of the contract administrator
    address public admin;

    // Mapping tracking whitelisted student representatives eligible to create markets
    mapping(address => bool) public isWhitelistedRepresentative;

    // Mapping tracking allowlisted payout calculation strategies
    mapping(address => bool) public isWhitelistedStrategy;

    // Fixed array of 3 oracle addresses assigned to validate all markets
    address[3] public oracleRegistry;

    // List of all deployed market contract addresses
    address[] public deployedMarkets;

    // Emitted when a new CampusMarket is created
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

    // Emitted when the whitelist status of a representative is updated
    event RepresentativeStatusChanged(address indexed representative, bool status);

    // Emitted when the allowlist status of a strategy is updated
    event StrategyStatusChanged(address indexed strategy, bool status);

    // Emitted when the oracle registry is updated
    event OracleRegistryUpdated(address[3] newOracles);

    // Restricts function call to the contract admin
    modifier onlyAdmin() {
        require(msg.sender == admin, "Only admin");
        _;
    }

    // Restricts function call to the admin or to a member of the oracle registry
    modifier onlyAdminOrOracle() {
        require(
            msg.sender == admin ||
            msg.sender == oracleRegistry[0] ||
            msg.sender == oracleRegistry[1] ||
            msg.sender == oracleRegistry[2],
            "Only admin or oracle"
        );
        _;
    }

    // Initializes MarketFactory setting deployer as admin and configuring oracles
    constructor(address[3] memory _oracles) {
        admin = msg.sender;
        oracleRegistry = _oracles;
    }

    // Updates whitelist status of a student representative (admin or oracle committee)
    function setRepresentativeStatus(address rep, bool status) external onlyAdminOrOracle {
        isWhitelistedRepresentative[rep] = status;
        emit RepresentativeStatusChanged(rep, status);
    }

    // Updates allowlist status of a payout strategy
    function setStrategyStatus(address strategy, bool status) external onlyAdmin {
        isWhitelistedStrategy[strategy] = status;
        emit StrategyStatusChanged(strategy, status);
    }

    // Updates the registry of 3 authorized oracles
    function setOracleRegistry(address[3] memory _newOracles) external onlyAdmin {
        oracleRegistry = _newOracles;
        emit OracleRegistryUpdated(_newOracles);
    }

    // Deploys a new CampusMarket instance after validating parameters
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
        require(
            msg.sender != oracleRegistry[0] &&
            msg.sender != oracleRegistry[1] &&
            msg.sender != oracleRegistry[2],
            "Creator cannot be an oracle"
        );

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

    // Returns all deployed market contract addresses
    function getDeployedMarkets() external view returns (address[] memory) {
        return deployedMarkets;
    }

    // Returns the registered oracle addresses
    function getOracleRegistry() external view returns (address[3] memory) {
        return oracleRegistry;
    }
}
