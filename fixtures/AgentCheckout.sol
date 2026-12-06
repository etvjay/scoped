// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// Reference gate for one seller. This verifies an issuer signature, not a ZK proof or a payment.
contract AgentCheckout {
    address public immutable issuer;
    address public immutable seller;
    mapping(bytes32 => bool) public revoked;
    mapping(bytes32 => bool) public consumed;
    bytes32 private constant TYPEHASH = keccak256(
        "Permit(address agent,bytes32 credential,bytes32 order,uint64 expiry)"
    );
    bytes32 private constant DOMAIN = keccak256(
        "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
    );
    error Denied();
    event Authorized(bytes32 indexed order, address indexed agent);

    constructor(address issuer_, address seller_) {
        if (issuer_ == address(0) || seller_ == address(0)) revert Denied();
        issuer = issuer_;
        seller = seller_;
    }

    function digest(address agent, bytes32 credential, bytes32 order, uint64 expiry)
        public view returns (bytes32)
    {
        bytes32 domain = keccak256(abi.encode(DOMAIN, keccak256("AgentCheckout"),
            keccak256("1"), block.chainid, address(this)));
        return keccak256(abi.encodePacked("\x19\x01", domain,
            keccak256(abi.encode(TYPEHASH, agent, credential, order, expiry))));
    }

    function revoke(bytes32 credential) external {
        if (msg.sender != issuer) revert Denied();
        revoked[credential] = true;
    }

    function authorize(bytes32 credential, bytes32 order, uint64 expiry, uint8 v, bytes32 r, bytes32 s)
        external
    {
        if (credential == bytes32(0) || order == bytes32(0) || block.timestamp >= expiry
            || revoked[credential] || consumed[order]) revert Denied();
        if (uint256(s) > 0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0
            || ecrecover(digest(msg.sender, credential, order, expiry), v, r, s) != issuer) revert Denied();
        consumed[order] = true;
        emit Authorized(order, msg.sender);
    }
}
