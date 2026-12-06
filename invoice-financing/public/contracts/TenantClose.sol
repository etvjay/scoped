// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {InvoiceClose} from "../../InvoiceClose.sol";
import {TenantAuthority} from "./TenantAuthority.sol";

contract TenantClose is InvoiceClose {
    constructor(TenantAuthority.Namespace memory name, Config memory settlement)
        InvoiceClose(_configure(name, settlement), name.exporterLabel)
    {}

    function _configure(TenantAuthority.Namespace memory name, Config memory settlement)
        private returns (Config memory)
    {
        settlement.registry = address(new TenantAuthority(name));
        settlement.subregistry = name.exporterRegistry;
        settlement.controller = name.exporterOwner;
        return settlement;
    }
}
