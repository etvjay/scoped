// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface InvoiceRegistry {
    function findOwner(string calldata label) external view returns (address);
    function getSubregistry(string calldata label) external view returns (address);
}

interface InvoiceVerifier {
    function verifyProof(uint256[2] calldata a,uint256[2][2] calldata b,uint256[2] calldata c,
        uint256[9] calldata signals) external view returns (bool);
}

interface InvoiceToken {
    function transferFrom(address from,address to,uint256 amount) external returns (bool);
    function transfer(address to,uint256 amount) external returns (bool);
    function approve(address spender,uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

interface InvoiceRouter {
    struct ExactInput {
        address tokenIn;
        address tokenOut;
        uint24 fee;
        address recipient;
        uint256 amountIn;
        uint256 amountOutMinimum;
        uint160 sqrtPriceLimitX96;
    }
    function exactInputSingle(ExactInput calldata params) external payable returns(uint256);
}

contract InvoiceClose {
    uint256 private constant FIELD = 21888242871839275222246405745257275088548364400416034343698204186575808495617;
    uint256 private constant HALF_ORDER = 0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0;
    bytes32 private constant QUOTE = keccak256("Quote(uint256 amountIn,uint64 advance,address recipient,uint64 deadline,uint256 nonce)");
    bytes32 private constant ACCEPT = keccak256("Accept(bytes32 quote,uint256 invoiceTag)");
    bytes32 private constant DOMAIN = keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
    struct Terms { uint256 amountIn; uint64 advance; address recipient; uint64 deadline; uint256 nonce; }
    struct Signature { uint8 v; bytes32 r; bytes32 s; }
    struct Proof { uint256[2] a; uint256[2][2] b; uint256[2] c; uint256[9] signals; }
    struct Config {
        address registry;
        address subregistry;
        address controller;
        address payout;
        address governed;
        address lenderSigner;
        address verifier;
        address router;
        address weth;
        address usdc;
        uint24 fee;
        uint256 issuerX;
        uint256 issuerY;
        uint256 maxInput;
    }
    Config private config;
    string public exporterLabel;
    uint256 public immutable business;
    mapping(uint256 => bool) public financed;
    mapping(uint256 => bool) public usedQuote;
    error Denied();
    error PayoutFailed();
    event Financed(uint256 indexed tag, bytes32 indexed quote, address indexed recipient, uint256 advance);

    constructor(Config memory cfg,string memory label) {
        require(cfg.controller != address(0) && cfg.payout != address(0) &&
            cfg.governed != address(0) && cfg.lenderSigner != address(0));
        require(cfg.registry.code.length != 0 && cfg.subregistry.code.length != 0 && cfg.router.code.length != 0
            && cfg.verifier.code.length != 0 && cfg.weth.code.length != 0 && cfg.usdc.code.length != 0);
        config = cfg;
        exporterLabel = label;
        business = uint256(keccak256(abi.encode(block.chainid,cfg.registry,label,cfg.subregistry,cfg.controller,cfg.payout))) % FIELD;
    }

    function currentDelegate() public view returns(address) {
        InvoiceRegistry registry = InvoiceRegistry(config.registry);
        if (registry.findOwner(exporterLabel) != config.controller ||
            registry.getSubregistry(exporterLabel) != config.subregistry) return address(0);
        return InvoiceRegistry(config.subregistry).findOwner("receivables");
    }

    function quoteDigest(Terms calldata t) public view returns(bytes32) {
        return _typed(keccak256(abi.encode(QUOTE,t.amountIn,t.advance,t.recipient,t.deadline,t.nonce)));
    }

    function acceptanceDigest(bytes32 quote,uint256 tag) public view returns(bytes32) {
        return _typed(keccak256(abi.encode(ACCEPT,quote,tag)));
    }

    function close(Terms calldata t,Signature calldata lender,Signature calldata agent,Proof calldata p) external {
        if (msg.sender != config.governed || t.recipient != config.payout || t.advance == 0 ||
            t.amountIn == 0 || t.amountIn > config.maxInput || block.timestamp >= t.deadline ||
            financed[p.signals[0]] || usedQuote[t.nonce]) revert Denied();
        bytes32 quote = quoteDigest(t);
        if (_recover(quote,lender) != config.lenderSigner) revert Denied();
        address delegate = currentDelegate();
        if (delegate == address(0) || _recover(acceptanceDigest(quote,p.signals[0]),agent) != delegate) revert Denied();
        if (p.signals[2] != config.issuerX || p.signals[3] != config.issuerY || p.signals[4] != business ||
            p.signals[5] != uint160(config.usdc) || p.signals[6] != t.advance ||
            p.signals[7] != uint256(quote) >> 128 || p.signals[8] != uint128(uint256(quote)) ||
            !InvoiceVerifier(config.verifier).verifyProof(p.a,p.b,p.c,p.signals)) revert Denied();
        financed[p.signals[0]] = true;
        usedQuote[t.nonce] = true;
        _payout(t);
        emit Financed(p.signals[0],quote,t.recipient,t.advance);
    }

    function _payout(Terms calldata t) private {
        InvoiceToken input = InvoiceToken(config.weth);
        InvoiceToken output = InvoiceToken(config.usdc);
        uint256 beforeOut = output.balanceOf(address(this));
        if (!input.transferFrom(msg.sender,address(this),t.amountIn) ||
            !input.approve(config.router,t.amountIn)) revert PayoutFailed();
        InvoiceRouter(config.router).exactInputSingle(InvoiceRouter.ExactInput(
            config.weth,config.usdc,config.fee,address(this),t.amountIn,t.advance,0
        ));
        if (!input.approve(config.router,0)) revert PayoutFailed();
        uint256 actual = output.balanceOf(address(this)) - beforeOut;
        if (actual < t.advance || !output.transfer(t.recipient,t.advance) ||
            (actual > t.advance && !output.transfer(msg.sender,actual-t.advance))) revert PayoutFailed();
    }

    function _typed(bytes32 hash) private view returns(bytes32) {
        bytes32 domain = keccak256(abi.encode(DOMAIN,keccak256("InvoiceClose"),
            keccak256("1"),block.chainid,address(this)));
        return keccak256(abi.encodePacked("\x19\x01",domain,hash));
    }

    function _recover(bytes32 digest,Signature calldata sig) private pure returns(address) {
        if (uint256(sig.s) > HALF_ORDER) return address(0);
        return ecrecover(digest,sig.v,sig.r,sig.s);
    }
}
