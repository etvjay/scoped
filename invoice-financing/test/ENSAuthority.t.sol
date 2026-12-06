// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface Vm {
    function prank(address) external;
    function warp(uint256) external;
}

interface Registry {
    struct Grant { address account; uint256 roleBitmap; }
    function initialize(Grant[] calldata grants) external;
    function register(string calldata label,address owner,address child,address resolver,uint256 roles,uint64 expiry)
        external returns (uint256);
    function grantRoles(uint256 id,uint256 roles,address account) external returns (bool);
    function unsafeTransfer(address to,uint256 id,bytes calldata data) external;
    function unregister(uint256 id) external;
    function findOwner(string calldata label) external view returns (address);
    function findTokenId(string calldata label) external view returns (uint256);
    function getSubregistry(string calldata label) external view returns (address);
}

// Local fork fixture. The delegated calls execute the canonical UserRegistry code.
contract RegistryFixtureProxy {
    address immutable implementation;
    constructor(address target) { implementation = target; }
    fallback() external {
        address target = implementation;
        assembly {
            calldatacopy(0, 0, calldatasize())
            let ok := delegatecall(gas(), target, 0, calldatasize(), 0, 0)
            returndatacopy(0, 0, returndatasize())
            if iszero(ok) { revert(0, returndatasize()) }
            return(0, returndatasize())
        }
    }
}

abstract contract ENSForkFixture {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    Registry constant ETH = Registry(address(bytes20(hex"d4ebcbbdf463c9c45784603db0ddd499bc44a8b4")));
    address constant IMPL = address(bytes20(hex"0822d199699f0a9d378617817a1439663234a126"));
    address constant REGISTRAR = address(bytes20(hex"f633e7fc17e2bbe0d0965d18ec1821dcb754a3d3"));
    address constant CORPORATE = address(0xC0);
    address constant A = address(0xA1);
    address constant B = address(0xB1);
    uint256 constant UNREGISTER = 1 << 12;
    uint256 constant TRANSFER_ADMIN = 1 << 156;
    string constant EXPORTER = "invoice-financing-fork-fixture";

    function onERC1155Received(address,address,uint256,uint256,bytes calldata) external pure returns (bytes4) {
        return this.onERC1155Received.selector;
    }

    function _namespace(address agent,uint64 expiry) internal returns (Registry child) {
        require(block.chainid == 11155111 && IMPL.code.length > 0, "use Sepolia fork");
        child = Registry(address(new RegistryFixtureProxy(IMPL)));
        Registry.Grant[] memory grants = new Registry.Grant[](1);
        grants[0] = Registry.Grant(address(this), 1);
        child.initialize(grants);
        vm.prank(REGISTRAR); // Fixture registration on the fork, never a live transaction.
        ETH.register(EXPORTER, CORPORATE, address(child), address(0), TRANSFER_ADMIN, expiry);
        require(ETH.findOwner(EXPORTER) == CORPORATE && ETH.getSubregistry(EXPORTER) == address(child));
        _assign(child, agent, expiry);
    }

    function _rotate(Registry child,address next,uint64 expiry) internal {
        uint256 childToken = child.findTokenId("receivables");
        vm.prank(CORPORATE);
        child.unregister(childToken);
        require(child.findOwner("receivables") == address(0));
        _assign(child, next, expiry);
        require(child.findOwner("receivables") == next);
    }

    function _assign(Registry child,address agent,uint64 expiry) private {
        uint256 token = child.register("receivables",address(this),address(0),address(0),
            TRANSFER_ADMIN | (UNREGISTER << 128),expiry);
        child.grantRoles(token,UNREGISTER,CORPORATE);
        child.unsafeTransfer(agent,child.findTokenId("receivables"),"");
    }
}

contract ENSAuthorityTest is ENSForkFixture {
    function testCurrentOwnerRotationAndExpiry() external {
        uint64 expiry = uint64(block.timestamp + 2 days);
        Registry child = _namespace(A, expiry);
        require(child.findOwner("receivables") == A);
        _rotate(child,B,expiry);
        uint256 token = ETH.findTokenId(EXPORTER);
        vm.prank(CORPORATE);
        ETH.unsafeTransfer(address(0xCAFE),token,"");
        require(ETH.findOwner(EXPORTER) != CORPORATE);
        vm.warp(expiry);
        require(ETH.findOwner(EXPORTER) == address(0) && child.findOwner("receivables") == address(0));
    }

}
