// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "../interfaces/IPayoutStrategy.sol";

// Implements parimutuel payout calculation using exact integer arithmetic in Wei
contract ParimutuelStrategy is IPayoutStrategy {
    
    // Calculates proportional parimutuel payout for a winning stake
    function payout(
        uint256 stake,
        uint256 winningPool,
        uint256 totalPool
    ) external pure override returns (uint256) {
        require(winningPool > 0, "Winning pool must be > 0");
        return (stake * totalPool) / winningPool;
    }
}
