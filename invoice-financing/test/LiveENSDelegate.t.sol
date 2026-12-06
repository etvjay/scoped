// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface LiveENSVm {
    function prank(address) external;
    function expectRevert(bytes calldata) external;
}

interface LiveENSRegistry {
    function findOwner(string calldata label) external view returns (address);
    function getSubregistry(string calldata label) external view returns (address);
    function findTokenId(string calldata label) external view returns (uint256);
    function getResource(uint256 tokenId) external view returns (uint256);
    function hasRootRoles(uint256 roles, address account) external view returns (bool);
    function register(string calldata label,address owner,address child,address resolver,uint256 roles,uint64 expiry)
        external returns (uint256);
    function unregister(uint256 tokenId) external;
    error EACUnauthorizedAccountRoles(uint256 resource, uint256 roles, address account);
}

contract LiveENSDelegateTest {
    LiveENSVm constant vm = LiveENSVm(address(uint160(uint256(keccak256("hevm cheat code")))));
    LiveENSRegistry constant ETH = LiveENSRegistry(address(bytes20(hex"d4ebcbbdf463c9c45784603db0ddd499bc44a8b4")));
    LiveENSRegistry constant SUB = LiveENSRegistry(address(bytes20(hex"785ce4b25caefd4330a3858eda307c95eaa22ae1")));
    address constant EXPORTER = address(bytes20(hex"687428a6fc5dcfe76ee602373b4960035fe2d8e3"));
    string constant PARENT = "private-invoice-finance-demo";
    string constant CHILD = "receivables";

    function testExporterCanReplaceRoleFreeDelegateOnLiveRegistry() external {
        require(block.chainid == 11155111, "use Sepolia fork");
        require(ETH.findOwner(PARENT) == EXPORTER && ETH.getSubregistry(PARENT) == address(SUB));
        require(SUB.findOwner(CHILD) == address(0));
        require(SUB.hasRootRoles(1 << 12, EXPORTER));
        uint64 expiry = uint64(block.timestamp + 30 days);

        vm.prank(EXPORTER);
        SUB.register(CHILD, address(0xA1), address(0), address(0), 0, expiry);
        require(SUB.findOwner(CHILD) == address(0xA1));
        uint256 id = SUB.findTokenId(CHILD);
        uint256 resource = SUB.getResource(id);
        vm.expectRevert(abi.encodeWithSelector(
            LiveENSRegistry.EACUnauthorizedAccountRoles.selector, resource, 1 << 12, address(0xA1)
        ));
        vm.prank(address(0xA1));
        SUB.unregister(id);

        vm.prank(EXPORTER);
        SUB.unregister(id);
        require(SUB.findOwner(CHILD) == address(0));
        vm.prank(EXPORTER);
        SUB.register(CHILD, address(0xB1), address(0), address(0), 0, expiry);
        require(SUB.findOwner(CHILD) == address(0xB1));
    }
}
