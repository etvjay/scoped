// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {InvoiceClose, InvoiceToken} from "../InvoiceClose.sol";
import {TenantAuthority, TenantClose} from "../public/contracts/TenantClose.sol";
import {Registry} from "./ENSAuthority.t.sol";
import {BloxFixture, BloxAccount} from "./BloxFixture.sol";

interface TenantTestVm {
    function prank(address) external;
    function warp(uint256) external;
    function deal(address,uint256) external;
    function addr(uint256) external returns (address);
    function sign(uint256,bytes32) external returns (uint8,bytes32,bytes32);
    function toString(uint256) external returns (string memory);
    function ffi(string[] calldata) external returns (bytes memory);
    function expectPartialRevert(bytes4) external;
}

interface TenantENSFactory {
    function deployProxy(address,uint256,bytes calldata) external returns (address);
}

interface TenantENSWrite {
    function setSubregistry(uint256,address) external;
    function grantRootRoles(uint256,address) external returns (bool);
    error EACUnauthorizedAccountRoles(uint256 resource,uint256 roles,address account);
}

interface TenantResolver {
    function initialize(Registry.Grant[] calldata,bytes[] calldata) external;
    function setAddress(bytes calldata,uint256,bytes calldata) external;
    function addr(bytes32,uint256) external view returns (bytes memory);
}

interface TenantUniversalResolver {
    function resolve(bytes calldata,bytes calldata) external view returns (bytes memory,address);
}

contract PublicTenantCloseTest is BloxFixture {
    TenantTestVm constant vm = TenantTestVm(address(uint160(uint256(keccak256("hevm cheat code")))));
    Registry constant ETH = Registry(0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4);
    Registry constant APP = Registry(0x785cE4B25caEFd4330a3858eda307C95EaA22aE1);
    address constant APP_OWNER = 0x687428a6fC5dCfE76eE602373b4960035fe2D8e3;
    TenantENSFactory constant ENS_FACTORY = TenantENSFactory(0xDa70306C98E97eCe36F997a21368e53298572991);
    address constant IMPL = 0x0822d199699f0a9D378617817a1439663234a126;
    address constant WETH = 0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14;
    address constant USDC = 0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238;
    address constant VERIFIER = 0x668548386f06431C4cc4268e5Da0f66984807971;
    address constant ROUTER = 0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E;
    string constant ROOT = "private-invoice-finance-demo";
    uint256 constant INPUT = 0.0001 ether;
    uint256 constant AGENT_A = uint256(keccak256("tenant fork delegate A"));
    uint256 constant AGENT_B = uint256(keccak256("tenant fork delegate B"));
    uint256 constant OTHER_AGENT = uint256(keccak256("tenant fork other delegate"));

    function testRotationAndCrossTenantIsolation() external {
        uint64 expiry = uint64(block.timestamp + 2 days);
        address owner1 = address(0xC1);
        address owner2 = address(0xC2);
        address lender1 = address(0xD1);
        address lender2 = address(0xD2);
        (TenantClose first,Registry child) = _tenant("fixture-first",owner1,lender1,vm.addr(AGENT_A),expiry);
        (TenantClose second,) = _tenant("fixture-second",owner2,lender2,vm.addr(OTHER_AGENT),expiry);
        (TenantClose otherPair,) = _tenantClose("fixture-first",owner1,lender2,child);
        require(first.currentDelegate()==vm.addr(AGENT_A) && second.currentDelegate()==vm.addr(OTHER_AGENT));
        require(first.business()!=second.business());
        _fund(first,lender1);
        _fund(second,lender2);

        InvoiceClose.Terms memory terms = InvoiceClose.Terms(INPUT,1_000_000,owner1,uint64(block.timestamp+1 days),1);
        bytes32 quote = first.quoteDigest(terms);
        require(quote!=otherPair.quoteDigest(terms));
        InvoiceClose.Proof memory proof = abi.decode(_fixture("proof",first.business(),terms.advance,quote),(InvoiceClose.Proof));
        bytes32 acceptance = first.acceptanceDigest(quote,proof.signals[0]);
        InvoiceClose.Signature memory lenderSig = _sign(1,quote);
        InvoiceClose.Signature memory stale = _sign(AGENT_A,acceptance);
        uint256 childId = child.findTokenId("receivables");
        vm.prank(owner1);
        child.unregister(childId);
        require(first.currentDelegate()==address(0));
        address replacement=vm.addr(AGENT_B);
        vm.prank(owner1);
        child.register("receivables",replacement,address(0),address(0),0,expiry);
        InvoiceClose.Signature memory fresh = _sign(AGENT_B,acceptance);
        _deny(first,lender1,terms,lenderSig,stale,proof);
        _deny(otherPair,lender2,terms,lenderSig,fresh,proof);
        _deny(first,lender2,terms,lenderSig,fresh,proof);
        require(InvoiceToken(WETH).balanceOf(lender1)==INPUT);
        require(InvoiceToken(WETH).balanceOf(lender2)==INPUT);
        uint256 before=InvoiceToken(USDC).balanceOf(owner1);
        vm.prank(lender1);
        first.close(terms,lenderSig,fresh,proof);
        require(InvoiceToken(USDC).balanceOf(owner1)==before+terms.advance);
        require(first.financed(proof.signals[0]) && first.usedQuote(1));
        require(!second.financed(proof.signals[0]) && !second.usedQuote(1));
    }

    function testAncestorRebindingAndExporterExpiryFailClosed() external {
        uint64 expiry=uint64(block.timestamp+1 days);
        (TenantClose first,Registry child)=_tenant("fixture-expiring",address(0xC1),address(0xD1),address(0xA1),expiry);
        require(first.currentDelegate()==address(0xA1));
        uint256 rootId=ETH.findTokenId(ROOT);
        vm.prank(APP_OWNER);
        TenantENSWrite(address(ETH)).setSubregistry(rootId,address(child));
        require(first.currentDelegate()==address(0));
        vm.prank(APP_OWNER);
        TenantENSWrite(address(ETH)).setSubregistry(rootId,address(APP));
        vm.warp(expiry);
        require(child.findOwner("receivables")==address(0xA1));
        require(first.currentDelegate()==address(0));
    }

    function testExporterNameResolvesThroughENSv2() external {
        uint64 expiry=uint64(block.timestamp+1 days);
        string memory label="fixture-resolver";
        address owner=address(0xC1);
        Registry.Grant[] memory grants=new Registry.Grant[](1);
        grants[0]=Registry.Grant(owner,0x1111111111111111111111111111111111111111111111111111111111111111);
        address resolver=ENS_FACTORY.deployProxy(0x115eb53F0c60696633855F90b138178Fb40b2b2C,19,
            abi.encodeCall(TenantResolver.initialize,(grants,new bytes[](0))));
        vm.prank(APP_OWNER);
        APP.register(label,owner,address(0),resolver,0,expiry);
        bytes memory dns=abi.encodePacked(hex"10",label,hex"1c",ROOT,hex"0365746800");
        bytes32 node=_namehash(keccak256(abi.encodePacked(bytes32(0),keccak256("eth"))),ROOT);
        vm.prank(owner);
        TenantResolver(resolver).setAddress(dns,60,abi.encodePacked(owner));
        (bytes memory data,address found)=TenantUniversalResolver(0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe)
            .resolve(dns,abi.encodeCall(TenantResolver.addr,(_namehash(node,label),60)));
        require(found==resolver && keccak256(abi.decode(data,(bytes)))==keccak256(abi.encodePacked(owner)));
    }

    function testScopedProvisionerCannotReplaceAnOnboardedExporterOrDelegate() external {
        address provisioner=address(0xC3);
        address owner=address(0xC1);
        address delegate=address(0xA1);
        uint64 expiry=uint64(block.timestamp+1 days);
        Registry.Grant[] memory grants=new Registry.Grant[](1);
        grants[0]=Registry.Grant(owner,1 | (1<<12));
        vm.prank(provisioner);
        Registry child=Registry(ENS_FACTORY.deployProxy(IMPL,20,abi.encodeCall(Registry.initialize,(grants))));
        vm.prank(APP_OWNER);
        require(TenantENSWrite(address(APP)).grantRootRoles(1,provisioner));
        vm.prank(provisioner);
        uint256 exporterId=APP.register("fixture-scoped",owner,address(child),address(0),0,expiry);
        vm.prank(owner);
        uint256 delegateId=child.register("receivables",delegate,address(0),address(0),0,expiry);

        vm.expectPartialRevert(TenantENSWrite.EACUnauthorizedAccountRoles.selector);
        vm.prank(provisioner);
        APP.unregister(exporterId);
        vm.expectPartialRevert(TenantENSWrite.EACUnauthorizedAccountRoles.selector);
        vm.prank(provisioner);
        TenantENSWrite(address(APP)).setSubregistry(exporterId,address(0));
        vm.expectPartialRevert(TenantENSWrite.EACUnauthorizedAccountRoles.selector);
        vm.prank(provisioner);
        child.unregister(delegateId);
        require(APP.findOwner("fixture-scoped")==owner && APP.getSubregistry("fixture-scoped")==address(child));
        require(child.findOwner("receivables")==delegate);
    }

    function testBringYourOwnFreshPairClosesAfterRotation() external {
        _runGovernedPair(false);
    }

    function testSandboxFreshPairClosesAfterRotation() external {
        _runGovernedPair(true);
    }

    function _runGovernedPair(bool sandbox) private {
        _mintLender();
        address owner=vm.addr(OWNER_KEY);
        address exporter=vm.addr(uint256(keccak256(bytes(sandbox ? "fresh sandbox exporter" : "fresh BYO exporter"))));
        uint64 expiry=uint64(block.timestamp+2 days);
        (TenantClose closing,Registry child)=_tenant(sandbox ? "sandbox-fresh" : "byo-fresh",
            exporter,address(lender),vm.addr(AGENT_A),expiry,owner);
        _configureLender(address(closing),WETH);
        BloxAccount.Meta memory approval=_meta(OWNER_KEY,BloxAccount.requestAndApproveExecution.selector,
            WETH,keccak256("INVOICE_APPROVAL"),InvoiceToken.approve.selector,abi.encode(address(closing),INPUT));
        bx.prank(BROADCASTER);
        _completed(lender.requestAndApproveExecution(approval));
        address source=sandbox ? vm.addr(uint256(keccak256("sandbox fixed funding fixture"))) : owner;
        vm.deal(source,INPUT);
        vm.prank(source);
        (bool ok,)=WETH.call{value:INPUT}(abi.encodeWithSignature("deposit()"));
        require(ok);
        vm.prank(source);
        require(InvoiceToken(WETH).transfer(address(lender),INPUT));

        InvoiceClose.Terms memory terms=InvoiceClose.Terms(INPUT,1_000_000,exporter,uint64(block.timestamp+1 days),1);
        bytes32 quote=closing.quoteDigest(terms);
        InvoiceClose.Proof memory proof=abi.decode(_fixture("proof",closing.business(),terms.advance,quote),(InvoiceClose.Proof));
        bytes32 acceptance=closing.acceptanceDigest(quote,proof.signals[0]);
        InvoiceClose.Signature memory lenderSig=_sign(OWNER_KEY,quote);
        InvoiceClose.Signature memory stale=_sign(AGENT_A,acceptance);
        uint256 tokenId=child.findTokenId("receivables");
        vm.prank(exporter);
        child.unregister(tokenId);
        address replacement=vm.addr(AGENT_B);
        vm.prank(exporter);
        child.register("receivables",replacement,address(0),address(0),0,expiry);

        uint256 before=InvoiceToken(USDC).balanceOf(exporter);
        uint256 denied=_governedClose(closing,terms,lenderSig,stale,proof);
        bx.prank(owner);
        BloxAccount.Record memory failed=lender.getTransaction(denied);
        require(failed.status==6 && failed.result==keccak256(abi.encodeWithSelector(InvoiceClose.Denied.selector)));
        require(InvoiceToken(USDC).balanceOf(exporter)==before && !closing.usedQuote(terms.nonce));
        require(InvoiceToken(WETH).balanceOf(address(lender))==INPUT);
        _completed(_governedClose(closing,terms,lenderSig,_sign(AGENT_B,acceptance),proof));
        require(InvoiceToken(USDC).balanceOf(exporter)==before+terms.advance);
        require(InvoiceToken(WETH).balanceOf(address(lender))==0);
        require(closing.usedQuote(terms.nonce) && closing.financed(proof.signals[0]));
    }

    function _governedClose(TenantClose closing,InvoiceClose.Terms memory terms,InvoiceClose.Signature memory lenderSig,
        InvoiceClose.Signature memory acceptance,InvoiceClose.Proof memory proof) private returns(uint256)
    {
        BloxAccount.Meta memory m=_meta(LENDER_KEY,BloxAccount.requestAndApproveExecution.selector,address(closing),
            keccak256("INVOICE_CLOSE"),InvoiceClose.close.selector,abi.encode(terms,lenderSig,acceptance,proof));
        bx.prank(BROADCASTER);
        return lender.requestAndApproveExecution(m);
    }

    function _namehash(bytes32 parent,string memory label) private pure returns (bytes32) {
        return keccak256(abi.encodePacked(parent,keccak256(bytes(label))));
    }

    function _tenant(string memory label,address owner,address lender,address agent,uint64 expiry)
        private returns (TenantClose,Registry)
    {
        return _tenant(label,owner,lender,agent,expiry,vm.addr(1));
    }

    function _tenant(string memory label,address owner,address lender,address agent,uint64 expiry,address quoteSigner)
        private returns (TenantClose,Registry)
    {
        require(block.chainid==11155111 && ETH.getSubregistry(ROOT)==address(APP));
        Registry.Grant[] memory grants=new Registry.Grant[](1);
        grants[0]=Registry.Grant(owner,1 | (1<<12));
        Registry child=Registry(ENS_FACTORY.deployProxy(IMPL,uint256(keccak256(bytes(label))),
            abi.encodeCall(Registry.initialize,(grants))));
        vm.prank(APP_OWNER);
        APP.register(label,owner,address(child),address(0),0,expiry);
        vm.prank(owner);
        child.register("receivables",agent,address(0),address(0),0,expiry+1);
        return _tenantClose(label,owner,lender,child,quoteSigner);
    }

    function _tenantClose(string memory label,address owner,address lender,Registry child) private returns (TenantClose,Registry) {
        return _tenantClose(label,owner,lender,child,vm.addr(1));
    }

    function _tenantClose(string memory label,address owner,address lender,Registry child,address quoteSigner) private returns (TenantClose,Registry) {
        (uint256 x,uint256 y)=abi.decode(_fixture("issuer",0,0,0),(uint256,uint256));
        return (new TenantClose(
            TenantAuthority.Namespace(ROOT,APP_OWNER,address(APP),label,owner,address(child)),
            InvoiceClose.Config(address(0),address(0),address(0),owner,lender,quoteSigner,VERIFIER,ROUTER,WETH,USDC,500,x,y,INPUT)
        ),child);
    }

    function _fund(TenantClose closing,address lender) private {
        vm.deal(lender,INPUT);
        vm.prank(lender);
        (bool ok,)=WETH.call{value:INPUT}(abi.encodeWithSignature("deposit()"));
        require(ok);
        vm.prank(lender);
        require(InvoiceToken(WETH).approve(address(closing),INPUT));
    }

    function _deny(TenantClose closing,address caller,InvoiceClose.Terms memory t,InvoiceClose.Signature memory lender,
        InvoiceClose.Signature memory delegate,InvoiceClose.Proof memory proof) private
    {
        uint256 before=InvoiceToken(USDC).balanceOf(t.recipient);
        vm.prank(caller);
        (bool ok,bytes memory reason)=address(closing).call(abi.encodeCall(InvoiceClose.close,(t,lender,delegate,proof)));
        require(!ok && keccak256(reason)==keccak256(abi.encodeWithSelector(InvoiceClose.Denied.selector)));
        require(!closing.financed(proof.signals[0]) && !closing.usedQuote(t.nonce));
        require(InvoiceToken(USDC).balanceOf(t.recipient)==before);
    }

    function _sign(uint256 key,bytes32 digest) private returns (InvoiceClose.Signature memory) {
        (uint8 v,bytes32 r,bytes32 s)=vm.sign(key,digest);
        return InvoiceClose.Signature(v,r,s);
    }

    function _fixture(string memory mode,uint256 business,uint256 advance,bytes32 quote) private returns (bytes memory) {
        string[] memory args=new string[](7);
        args[0]="node"; args[1]="invoice-financing/proof.cjs"; args[2]=mode;
        args[3]=vm.toString(business); args[4]=vm.toString(uint160(USDC));
        args[5]=vm.toString(advance); args[6]=vm.toString(uint256(quote));
        return vm.ffi(args);
    }
}
