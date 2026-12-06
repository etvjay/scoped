// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {InvoiceToken} from "../../InvoiceClose.sol";

interface SandboxReplayState {
    function usedQuote(uint256 nonce) external view returns (bool);
}

/// One expired sandbox quote, one bounded transfer, and no alternative recipient.
contract SandboxRecovery {
    address public constant WETH = 0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14;
    uint256 public constant MAX_INPUT = 0.0001 ether;
    address public immutable governed;
    SandboxReplayState public immutable settlement;
    address public immutable treasury;
    address public immutable keeper;
    uint256 public immutable amount;
    uint256 public immutable quoteNonce;
    uint64 public immutable expiresAt;
    bool public reclaimed;

    error RecoveryDenied();
    event Reclaimed(uint256 indexed quoteNonce, address indexed governed, address indexed treasury, uint256 amount);

    constructor(address account, address gate, address to, address operator, uint256 input, uint256 nonce, uint64 expiry) {
        if (block.chainid != 11155111 || account.code.length == 0 || gate.code.length == 0
            || to == address(0) || operator == address(0) || account == to
            || input == 0 || input > MAX_INPUT || expiry <= block.timestamp) revert RecoveryDenied();
        governed = account;
        settlement = SandboxReplayState(gate);
        treasury = to;
        keeper = operator;
        amount = input;
        quoteNonce = nonce;
        expiresAt = expiry;
    }

    function reclaim() external {
        if (msg.sender != keeper || block.timestamp < expiresAt || reclaimed || settlement.usedQuote(quoteNonce)) {
            revert RecoveryDenied();
        }
        reclaimed = true;
        if (!InvoiceToken(WETH).transferFrom(governed,treasury,amount)) revert RecoveryDenied();
        emit Reclaimed(quoteNonce,governed,treasury,amount);
    }
}
