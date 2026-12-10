// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface ICampusMarket {
    function stakeInFavor() external payable;
    function claim() external;
}

// Test-only staker used by the Hardhat suite. In mode RejectEther it refuses
// every payment; in mode Reenter it calls claim() again from receive().
contract ClaimAttacker {
    enum Mode { RejectEther, Reenter }

    ICampusMarket public immutable market;
    Mode public immutable mode;
    bool public reentered;

    constructor(address _market, Mode _mode) {
        market = ICampusMarket(_market);
        mode = _mode;
    }

    function stake() external payable {
        market.stakeInFavor{value: msg.value}();
    }

    function claim() external {
        market.claim();
    }

    receive() external payable {
        if (mode == Mode.RejectEther) revert("no ether");
        reentered = true;
        market.claim();
    }
}
