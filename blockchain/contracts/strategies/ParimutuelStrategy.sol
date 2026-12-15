// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "../interfaces/IPayoutStrategy.sol";

/// @title ParimutuelStrategy
/// @notice Parimutuel payout: winners share the whole pool in proportion to
///         their stakes. Exact integer arithmetic in Wei, rounded down; the
///         rounding dust stays in the market contract.
contract ParimutuelStrategy is IPayoutStrategy {
    /// @inheritdoc IPayoutStrategy
    function payout(
        uint256 stake,
        uint256 winningPool,
        uint256 totalPool
    ) external pure override returns (uint256) {
        require(winningPool > 0, "Winning pool must be > 0");
        return (stake * totalPool) / winningPool;
    }
}
