// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {SandboxRecovery} from "../public/contracts/SandboxRecovery.sol";
import {BloxFixture, BloxAccount} from "./BloxFixture.sol";
import {InvoiceToken} from "../InvoiceClose.sol";

interface SandboxVm {
    function deal(address,uint256) external;
    function warp(uint256) external;
    function expectRevert(bytes4) external;
}

contract RecoveryReplay {
    mapping(uint256 => bool) public usedQuote;
    function consume(uint256 nonce) external { usedQuote[nonce] = true; }
}

contract SandboxRecoveryTest is BloxFixture {
    SandboxVm constant vm = SandboxVm(address(uint160(uint256(keccak256("hevm cheat code")))));
    address constant WETH = 0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14;
    uint256 constant AMOUNT = 0.0001 ether;
    address constant TREASURY = address(0xC1);
    address constant KEEPER = address(0xC2);
    uint256 constant NONCE = 17;
    SandboxRecovery recovery;
    RecoveryReplay settlement;
    uint64 expiration;

    function setUp() external {
        require(block.chainid == 11155111);
        _mintLender();
        settlement = new RecoveryReplay();
        expiration = uint64(block.timestamp + 120);
        recovery = new SandboxRecovery(address(lender),address(settlement),TREASURY,KEEPER,AMOUNT,NONCE,expiration);
        _configureLender(address(settlement),WETH);
        BloxAccount.Meta memory approval = _meta(OWNER_KEY,BloxAccount.requestAndApproveExecution.selector,
            WETH,keccak256("INVOICE_APPROVAL"),InvoiceToken.approve.selector,abi.encode(address(recovery),AMOUNT));
        bx.prank(BROADCASTER);
        _completed(lender.requestAndApproveExecution(approval));
        vm.deal(address(this),AMOUNT);
        (bool ok,) = WETH.call{value:AMOUNT}(abi.encodeWithSignature("deposit()"));
        require(ok && InvoiceToken(WETH).transfer(address(lender),AMOUNT));
    }

    function testRecoverOnceAfterExpiryOnlyToTreasury() external {
        vm.expectRevert(SandboxRecovery.RecoveryDenied.selector);
        bx.prank(KEEPER);
        recovery.reclaim();
        vm.warp(expiration);
        vm.expectRevert(SandboxRecovery.RecoveryDenied.selector);
        bx.prank(bx.addr(LENDER_KEY));
        recovery.reclaim();
        uint256 before = InvoiceToken(WETH).balanceOf(TREASURY);
        bx.prank(KEEPER);
        recovery.reclaim();
        require(InvoiceToken(WETH).balanceOf(TREASURY)-before == AMOUNT);
        require(InvoiceToken(WETH).balanceOf(address(lender)) == 0);
        vm.expectRevert(SandboxRecovery.RecoveryDenied.selector);
        bx.prank(KEEPER);
        recovery.reclaim();
    }

    function testConsumedQuoteCannotReclaim() external {
        settlement.consume(NONCE);
        vm.warp(expiration);
        vm.expectRevert(SandboxRecovery.RecoveryDenied.selector);
        bx.prank(KEEPER);
        recovery.reclaim();
        require(InvoiceToken(WETH).balanceOf(address(lender)) == AMOUNT);
    }
}
