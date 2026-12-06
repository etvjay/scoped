// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface BloxFactory {
    function cloneBlox(address owner,address broadcaster,address recovery,uint256 delay) external returns(address);
}

interface BloxAccount {
    struct Call { address requester; address target; uint256 value; uint256 gasLimit; bytes32 operation; bytes4 selector; bytes params; }
    struct Payment { address recipient; uint256 nativeAmount; address token; uint256 tokenAmount; }
    struct Record { uint256 id; uint256 release; uint8 status; Call call; bytes32 message; bytes32 result; Payment payment; }
    struct Params { uint256 chain; uint256 nonce; address handler; bytes4 selector; uint8 action; uint256 deadline; uint256 maxGasPrice; address signer; }
    struct Meta { Record record; Params params; bytes32 message; bytes signature; bytes data; }
    function generateUnsignedMetaTransactionForNew(address,address,uint256,uint256,bytes32,bytes4,bytes calldata,Params calldata)
        external view returns(Meta memory);
    function guardConfigBatchRequestAndApprove(Meta calldata) external returns(uint256);
    function roleConfigBatchRequestAndApprove(Meta calldata) external returns(uint256);
    function requestAndApproveExecution(Meta calldata) external returns(uint256);
    function getTransaction(uint256) external view returns(Record memory);
}

interface BloxVm {
    function addr(uint256) external returns(address);
    function sign(uint256,bytes32) external returns(uint8,bytes32,bytes32);
    function prank(address) external;
}

abstract contract BloxFixture {
    BloxVm constant bx=BloxVm(address(uint160(uint256(keccak256("hevm cheat code")))));
    BloxFactory constant FACTORY=BloxFactory(0xd0B7fb73518a6F02A06213c909EcB9F410C48Da8);
    uint256 constant OWNER_KEY=uint256(keccak256("invoice fork lender owner"));
    uint256 constant LENDER_KEY=uint256(keccak256("invoice fork lender agent"));
    address constant BROADCASTER=address(0xB0);
    string constant CLOSE_SIG="close((uint256,uint64,address,uint64,uint256),(uint8,bytes32,bytes32),(uint8,bytes32,bytes32),(uint256[2],uint256[2][2],uint256[2],uint256[9]))";
    string constant APPROVE_SIG="approve(address,uint256)";
    bytes32 constant ROLE=keccak256("INVOICE_AGENT");
    struct Action { uint8 kind; bytes data; }
    struct Permission { bytes4 selector; uint16 actions; bytes4[] handlers; }
    BloxAccount lender;

    function _mintLender() internal {
        address owner=bx.addr(OWNER_KEY);
        bx.prank(owner);
        lender=BloxAccount(FACTORY.cloneBlox(owner,BROADCASTER,address(0xB2),86400));
    }

    function _configureLender(address gate,address weth) internal {
        bytes4 close=bytes4(keccak256(bytes(CLOSE_SIG)));
        bytes4 approve=bytes4(keccak256(bytes(APPROVE_SIG)));
        bytes4 handler=BloxAccount.requestAndApproveExecution.selector;
        uint8[] memory actions=new uint8[](2);
        actions[0]=3; actions[1]=6;
        Action[] memory guard=new Action[](4);
        guard[0]=Action(2,abi.encode(CLOSE_SIG,"INVOICE_CLOSE",actions));
        guard[1]=Action(0,abi.encode(close,gate));
        guard[2]=Action(2,abi.encode(APPROVE_SIG,"INVOICE_APPROVAL",actions));
        guard[3]=Action(0,abi.encode(approve,weth));
        BloxAccount.Meta memory config=_meta(OWNER_KEY,BloxAccount.guardConfigBatchRequestAndApprove.selector,
            address(lender),keccak256("GUARD_CONFIG_BATCH"),bytes4(keccak256("executeGuardConfigBatch((uint8,bytes)[])")),abi.encode(guard));
        bx.prank(BROADCASTER);
        _completed(lender.guardConfigBatchRequestAndApprove(config));
        Action[] memory roles=new Action[](7);
        roles[0]=Action(0,abi.encode("INVOICE_AGENT",uint256(1)));
        roles[1]=Action(2,abi.encode(ROLE,bx.addr(LENDER_KEY)));
        roles[2]=_permit(ROLE,close,1<<3,close);
        roles[3]=_permit(ROLE,handler,1<<3,close);
        roles[4]=_permit(keccak256("BROADCASTER_ROLE"),close,1<<6,close);
        roles[5]=_permit(keccak256("BROADCASTER_ROLE"),approve,1<<6,approve);
        roles[6]=_permit(keccak256("OWNER_ROLE"),approve,1<<3,approve);
        config=_meta(OWNER_KEY,BloxAccount.roleConfigBatchRequestAndApprove.selector,
            address(lender),keccak256("ROLE_CONFIG_BATCH"),bytes4(keccak256("executeRoleConfigBatch((uint8,bytes)[])")),abi.encode(roles));
        bx.prank(BROADCASTER);
        _completed(lender.roleConfigBatchRequestAndApprove(config));
    }

    function _permit(bytes32 role,bytes4 selector,uint16 actions,bytes4 first) private pure returns(Action memory) {
        bytes4[] memory handlers=new bytes4[](1);
        handlers[0]=first;
        return Action(4,abi.encode(role,Permission(selector,actions,handlers)));
    }

    function _permit(bytes32 role,bytes4 selector,uint16 actions,bytes4 first,bytes4 second)
        private pure returns(Action memory)
    {
        bytes4[] memory handlers=new bytes4[](2);
        handlers[0]=first; handlers[1]=second;
        return Action(4,abi.encode(role,Permission(selector,actions,handlers)));
    }

    function _meta(uint256 key,bytes4 handler,address target,bytes32 operation,bytes4 selector,bytes memory params)
        internal returns(BloxAccount.Meta memory m)
    {
        address signer=bx.addr(key);
        m=lender.generateUnsignedMetaTransactionForNew(signer,target,0,3_000_000,operation,selector,params,
            BloxAccount.Params(block.chainid,0,address(lender),handler,3,block.timestamp+1 days,1 gwei,signer));
        (uint8 v,bytes32 r,bytes32 s)=bx.sign(key,m.message);
        m.signature=abi.encodePacked(r,s,v);
    }

    function _completed(uint256 id) internal {
        bx.prank(bx.addr(OWNER_KEY));
        require(lender.getTransaction(id).status==5,"Blox transaction not completed");
    }
}
