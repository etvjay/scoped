// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// Local fixture for validating the receipt commitment and replay behavior.
contract ReceiptAnchor {
    mapping(address => mapping(bytes32 => bool)) public anchored;
    event Anchored(address indexed author, bytes32 indexed digest);
    error InvalidDigest();
    error AlreadyAnchored();

    function anchor(bytes32 digest) external {
        if (digest == bytes32(0)) revert InvalidDigest();
        if (anchored[msg.sender][digest]) revert AlreadyAnchored();
        anchored[msg.sender][digest] = true;
        emit Anchored(msg.sender, digest);
    }
}
