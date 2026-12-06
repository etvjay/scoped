// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./ReceiptAnchor.sol";

contract ReceiptAnchorTest {
    function testAnchorAndRejectReplay() external {
        ReceiptAnchor target = new ReceiptAnchor();
        bytes32 digest = keccak256("fixture receipt");
        target.anchor(digest);
        require(target.anchored(address(this), digest));
        try target.anchor(digest) { revert("accepted replay"); }
        catch (bytes memory reason) {
            require(bytes4(reason) == ReceiptAnchor.AlreadyAnchored.selector);
        }
    }

    function testRejectZero() external {
        ReceiptAnchor target = new ReceiptAnchor();
        try target.anchor(bytes32(0)) { revert("accepted zero"); }
        catch (bytes memory reason) {
            require(bytes4(reason) == ReceiptAnchor.InvalidDigest.selector);
        }
    }
}
