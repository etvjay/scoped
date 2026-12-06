// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import "./AgentCheckout.sol";

interface CheckoutVm {
    function addr(uint256) external returns (address);
    function sign(uint256, bytes32) external returns (uint8, bytes32, bytes32);
    function prank(address) external;
    function expectRevert(bytes4) external;
    function warp(uint256) external;
}

contract AgentCheckoutTest {
    CheckoutVm constant vm = CheckoutVm(address(uint160(uint256(keccak256("hevm cheat code")))));
    bytes32 constant CREDENTIAL = keccak256("random fixture credential");
    bytes32 constant ORDER = keccak256("fixture order");
    uint64 constant EXPIRY = 100;
    AgentCheckout gate;

    function setUp() external {
        vm.warp(1);
        gate = new AgentCheckout(vm.addr(1), address(this));
    }

    function testAuthorizeAndRejectReplay() external {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(1, gate.digest(address(this), CREDENTIAL, ORDER, EXPIRY));
        gate.authorize(CREDENTIAL, ORDER, EXPIRY, v, r, s);
        require(gate.consumed(ORDER));
        vm.expectRevert(AgentCheckout.Denied.selector);
        gate.authorize(CREDENTIAL, ORDER, EXPIRY, v, r, s);
    }

    function testRejectChangedOrderWrongAgentAndChangedSellerGate() external {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(1, gate.digest(address(this), CREDENTIAL, ORDER, EXPIRY));
        vm.expectRevert(AgentCheckout.Denied.selector);
        gate.authorize(CREDENTIAL, keccak256("changed order"), EXPIRY, v, r, s);
        vm.prank(address(123));
        vm.expectRevert(AgentCheckout.Denied.selector);
        gate.authorize(CREDENTIAL, ORDER, EXPIRY, v, r, s);
        AgentCheckout other = new AgentCheckout(vm.addr(1), address(456));
        vm.expectRevert(AgentCheckout.Denied.selector);
        other.authorize(CREDENTIAL, ORDER, EXPIRY, v, r, s);
        require(!gate.consumed(ORDER));
    }

    function testRejectExpiryAndRevocation() external {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(1, gate.digest(address(this), CREDENTIAL, ORDER, EXPIRY));
        vm.expectRevert(AgentCheckout.Denied.selector);
        gate.revoke(CREDENTIAL);
        vm.warp(EXPIRY);
        vm.expectRevert(AgentCheckout.Denied.selector);
        gate.authorize(CREDENTIAL, ORDER, EXPIRY, v, r, s);
        vm.warp(EXPIRY - 1);
        vm.prank(vm.addr(1));
        gate.revoke(CREDENTIAL);
        vm.expectRevert(AgentCheckout.Denied.selector);
        gate.authorize(CREDENTIAL, ORDER, EXPIRY, v, r, s);
    }
}
