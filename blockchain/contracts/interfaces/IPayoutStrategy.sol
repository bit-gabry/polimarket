// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// Interface defining the payout calculation strategy for prediction markets
interface IPayoutStrategy {
    
    // Calculates the payout amount for a user's winning stake
    function payout(
        uint256 stake,
        uint256 winningPool,
        uint256 totalPool
    ) external view returns (uint256);
}
