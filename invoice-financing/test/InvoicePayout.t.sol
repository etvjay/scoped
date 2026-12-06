// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;
import "../InvoiceClose.sol";
import "./generated/Groth16Verifier.sol";
import "./ENSAuthority.t.sol";
import "./BloxFixture.sol";

interface PayoutVm {
    function ffi(string[] calldata args) external returns(bytes memory);
    function toString(uint256 n) external pure returns(string memory);
    function addr(uint256 n) external returns(address);
    function sign(uint256 n,bytes32 digest) external returns(uint8,bytes32,bytes32);
    function deal(address target,uint256 balance) external;
}

contract InvoicePayoutTest is ENSForkFixture,BloxFixture {
    PayoutVm constant tools=PayoutVm(address(uint160(uint256(keccak256("hevm cheat code")))));
    address constant WETH=0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14;
    address constant USDC=0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238;
    address constant ROUTER=0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E;
    uint256 constant INPUT=0.0001 ether;
    uint256 constant OLD_KEY=uint256(keccak256("invoice fork agent A"));
    uint256 constant NEW_KEY=uint256(keccak256("invoice fork agent B"));
    InvoiceClose target;
    Registry child;

    function setUp() external {
        require(block.chainid==11155111,"use Sepolia fork");
        _mintLender();
        child=_namespace(tools.addr(OLD_KEY),uint64(block.timestamp+2 days));
        (uint256 x,uint256 y)=abi.decode(_fixture("issuer",0,0,0),(uint256,uint256));
        target=new InvoiceClose(InvoiceClose.Config({
            registry:address(ETH),subregistry:address(child),controller:CORPORATE,payout:CORPORATE,
            governed:address(lender),lenderSigner:tools.addr(1),verifier:address(new Groth16Verifier()),
            router:ROUTER,weth:WETH,usdc:USDC,fee:500,issuerX:x,issuerY:y,maxInput:INPUT
        }),EXPORTER);
        tools.deal(address(this),INPUT);
        (bool ok,)=WETH.call{value:INPUT}(abi.encodeWithSignature("deposit()"));
        require(ok && InvoiceToken(WETH).transfer(address(lender),INPUT));
        _configureLender(address(target),WETH);
        BloxAccount.Meta memory approval=_meta(OWNER_KEY,BloxAccount.requestAndApproveExecution.selector,
            WETH,keccak256("INVOICE_APPROVAL"),InvoiceToken.approve.selector,abi.encode(address(target),INPUT));
        bx.prank(BROADCASTER);
        _completed(lender.requestAndApproveExecution(approval));
    }

    function testRealProofSwapRotationAndRollback() external {
        InvoiceClose.Terms memory t=InvoiceClose.Terms(INPUT,150_000_000,CORPORATE,uint64(block.timestamp+100),1);
        bytes32 quote=target.quoteDigest(t);
        InvoiceClose.Proof memory p=_prove(t.advance,quote);
        _rotate(child,tools.addr(NEW_KEY),uint64(block.timestamp+2 days));
        _fails(t,quote,p,OLD_KEY,InvoiceClose.Denied.selector);
        // This valid proof reaches the router, but the pool cannot pay the requested advance.
        _failsWithHash(t,quote,p,NEW_KEY,keccak256(abi.encodeWithSignature("Error(string)","Too little received")));
        require(!target.financed(p.signals[0])&&!target.usedQuote(1));
        require(InvoiceToken(WETH).balanceOf(address(lender))==INPUT);
        t.advance=1_000_000;
        quote=target.quoteDigest(t);
        InvoiceClose.Proof memory affordable=_prove(t.advance,quote);
        require(affordable.signals[0]==p.signals[0]);
        uint256 before=InvoiceToken(USDC).balanceOf(CORPORATE);
        _fails(t,quote,affordable,OLD_KEY,InvoiceClose.Denied.selector);
        _completed(_close(t,quote,affordable,NEW_KEY));
        require(InvoiceToken(USDC).balanceOf(CORPORATE)-before==t.advance);
        require(target.financed(affordable.signals[0])&&target.usedQuote(1));
        _fails(t,quote,affordable,NEW_KEY,InvoiceClose.Denied.selector);
    }

    function testAgentCannotMoveTreasuryFunds() external {
        BloxAccount.Meta memory m=_meta(LENDER_KEY,BloxAccount.requestAndApproveExecution.selector,
            WETH,keccak256("INVOICE_APPROVAL"),InvoiceToken.approve.selector,abi.encode(tools.addr(LENDER_KEY),INPUT));
        bx.prank(BROADCASTER);
        try lender.requestAndApproveExecution(m) { revert("agent changed allowance"); }
        catch(bytes memory reason) {
            require(keccak256(reason)==keccak256(abi.encodeWithSignature(
                "SignerNotAuthorized(address)",tools.addr(LENDER_KEY))));
        }
        require(InvoiceToken(WETH).balanceOf(address(lender))==INPUT);
    }

    function _fails(InvoiceClose.Terms memory t,bytes32 quote,InvoiceClose.Proof memory p,uint256 agent,bytes4 expected) private {
        _failsWithHash(t,quote,p,agent,keccak256(abi.encodeWithSelector(expected)));
    }

    function _failsWithHash(InvoiceClose.Terms memory t,bytes32 quote,InvoiceClose.Proof memory p,uint256 agent,bytes32 expected) private {
        uint256 id=_close(t,quote,p,agent);
        bx.prank(bx.addr(OWNER_KEY));
        BloxAccount.Record memory record=lender.getTransaction(id);
        require(record.status==6 && record.result==expected,"unexpected Blox execution result");
    }

    function _close(InvoiceClose.Terms memory t,bytes32 quote,InvoiceClose.Proof memory p,uint256 agent) private returns(uint256) {
        BloxAccount.Meta memory m=_meta(LENDER_KEY,BloxAccount.requestAndApproveExecution.selector,
            address(target),keccak256("INVOICE_CLOSE"),InvoiceClose.close.selector,
            abi.encode(t,_sign(1,quote),_sign(agent,target.acceptanceDigest(quote,p.signals[0])),p));
        bx.prank(BROADCASTER);
        return lender.requestAndApproveExecution(m);
    }

    function _prove(uint256 advance,bytes32 quote) private returns(InvoiceClose.Proof memory) {
        return abi.decode(_fixture("proof",target.business(),advance,uint256(quote)),(InvoiceClose.Proof));
    }

    function _fixture(string memory mode,uint256 business,uint256 advance,uint256 quote) private returns(bytes memory) {
        string[] memory args=new string[](7);
        args[0]="node"; args[1]="invoice-financing/proof.cjs"; args[2]=mode;
        args[3]=tools.toString(business); args[4]=tools.toString(uint160(USDC));
        args[5]=tools.toString(advance); args[6]=tools.toString(quote);
        return tools.ffi(args);
    }

    function _sign(uint256 key,bytes32 digest) private returns(InvoiceClose.Signature memory) {
        (uint8 v,bytes32 r,bytes32 s)=tools.sign(key,digest);
        return InvoiceClose.Signature(v,r,s);
    }
}
