// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {InvoiceRegistry} from "../../InvoiceClose.sol";

contract TenantAuthority is InvoiceRegistry {
    InvoiceRegistry public constant ETH = InvoiceRegistry(0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4);

    struct Namespace {
        string rootLabel;
        address rootOwner;
        address appRegistry;
        string exporterLabel;
        address exporterOwner;
        address exporterRegistry;
    }

    Namespace private path;
    bytes32 private immutable exporterLabelHash;

    error InvalidNamespace();

    constructor(Namespace memory name) {
        if (block.chainid != 11155111 || bytes(name.rootLabel).length == 0
            || bytes(name.exporterLabel).length == 0 || name.rootOwner == address(0)
            || name.exporterOwner == address(0) || name.appRegistry.code.length == 0
            || name.exporterRegistry.code.length == 0 || name.appRegistry == name.exporterRegistry) {
            revert InvalidNamespace();
        }
        path = name;
        exporterLabelHash = keccak256(bytes(name.exporterLabel));
        if (!_isBound()) revert InvalidNamespace();
    }

    function namespace() external view returns (Namespace memory) {
        return path;
    }

    function findOwner(string calldata label) external view returns (address) {
        return _matches(label) ? path.exporterOwner : address(0);
    }

    function getSubregistry(string calldata label) external view returns (address) {
        return _matches(label) ? path.exporterRegistry : address(0);
    }

    function currentDelegate() external view returns (address) {
        return _isBound() ? InvoiceRegistry(path.exporterRegistry).findOwner("receivables") : address(0);
    }

    function _matches(string calldata label) private view returns (bool) {
        return keccak256(bytes(label)) == exporterLabelHash && _isBound();
    }

    function _isBound() private view returns (bool) {
        InvoiceRegistry app = InvoiceRegistry(path.appRegistry);
        return ETH.findOwner(path.rootLabel) == path.rootOwner
            && ETH.getSubregistry(path.rootLabel) == address(app)
            && app.findOwner(path.exporterLabel) == path.exporterOwner
            && app.getSubregistry(path.exporterLabel) == path.exporterRegistry;
    }
}
