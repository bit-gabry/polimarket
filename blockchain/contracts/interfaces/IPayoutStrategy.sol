// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title IPayoutStrategy
/// @notice Strategy interface for payout rules: a CampusMarket delegates the
///         payout computation to the strategy chosen at creation time.
interface IPayoutStrategy {
    /// @notice Payout owed for a winning stake.
    /// @param stake Winning stake of the participant, in Wei.
    /// @param winningPool Sum of all stakes on the winning side, in Wei.
    /// @param totalPool Sum of all stakes on both sides, in Wei.
    /// @return Amount to transfer to the participant, in Wei.
    function payout(
        uint256 stake,
        uint256 winningPool,
        uint256 totalPool
    ) external view returns (uint256);
}
