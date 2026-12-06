# Sepolia public invoice namespace registration

Verified 2026-12-06T10:55:02.441Z with Node 24.19.0 and viem 2.58.10 against PublicNode and Tenderly. Network: Sepolia (`11155111`). Approved private manifest SHA-256: `84c129917ce2ea106278f62513266f17aec57605d7b5dd2d32177edd91c74ccf`. This record contains no signing material or private manifest.

| Nonce | Action | Transaction | Block | Fee (wei) |
|---:|---|---|---:|---:|
| 18 | Mint 8.000021 registrar test USDC | [Receipt](https://sepolia.etherscan.io/tx/0x96f810ff9d65eb62ad821b65159a23d22adc26acc129b7514af6150e72f0837b) | 12281845 | 196761053772 |
| 19 | Approve exactly 8.000021 registrar test USDC | [Receipt](https://sepolia.etherscan.io/tx/0xddedb10171f77e8101201c8fbd29d61fbbd53239420f2c87689920ea804648f0) | 12281846 | 179683910268 |
| 20 | Publish registration commitment | [Receipt](https://sepolia.etherscan.io/tx/0xe8c219864b3f895621b32ae3c3036bc69efd40f27ecd3f587973e0c715318bc1) | 12281848 | 177521972904 |
| 21 | Register `invoice-financing-sandbox.eth` for one year | [Receipt](https://sepolia.etherscan.io/tx/0xbf77149d2b934c16059a85f07b76dbfbb15bb2a3b48d948a59d2da2d35823f71) | 12281853 | 1083004615762 |

First preflight passed at block 12281840, but the local verifier rejected viem's omission of the decoded zero native value before any send. Both providers still reported mined and pending nonce 18. Offline reproduction confirmed normalization of the absent value to zero, without changing any approved bytes. The resumed runner verified the manifest digest, repeated the exact `eth_simulateV1` sequence at block 12281844 with `validation: true`, and checked all four signed envelopes before sending. Simulation gas: 140589, 128274, 127458, 770779. Registrar commitment window: 60 seconds inclusive to 86400 seconds exclusive. The reveal simulation passed at age 60 seconds; the reveal mined at age 84 seconds.

To reproduce the reads with viem on each RPC (`https://ethereum-sepolia-rpc.publicnode.com`, `https://sepolia.gateway.tenderly.co`):

1. Use `getTransaction` and `getTransactionReceipt` for the four linked hashes. Compare nonce, signer, target, fees, calldata hash and canonical block; all receipts succeeded with at least two confirmations at verification.
2. At block `12281853`, call `findOwner(string)`, `getSubregistry(string)`, `getResolver(string)` and `findExpiry(string)` on ENSv2 `.eth` registry `0xD4eBcbBdF463C9c45784603Db0dDD499BC44A8B4`, with label `invoice-financing-sandbox`. Both providers returned owner `0x687428a6fC5dCfE76eE602373b4960035fe2D8e3`, registry `0x31Afe028210b32cc40E3cd77E252bd345d0b1864`, resolver `0x2Ad7eD7AfA3162b93C0c4A0110ae56a2d1a6f6A4`, and expiry `1828090488`.
3. At the same block, use `getEnsAddress` with `name: 'invoice-financing-sandbox.eth'`, `universalResolverAddress: '0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe'`, `strict: true`, and a client with `ccipRead: false`. Run with and without `coinType: 60n`. Both providers resolved both queries to the owner.
4. Read `balanceOf(owner)` and `allowance(owner, registrar)` on registrar token `0x240b0316Df57887DBBE58b586508b19e633a14aa`. The balance rose by 8000021 raw units on mint, allowance rose by the same amount on approval, and both were zero after registration. On registrar `0xf633e7FC17e2bbE0D0965D18ec1821dcB754a3d3`, `commitmentAt(0xabbc2f8a3368b312182b73d13ddbad92929445d799733b542f522ea46554b2dc)` was the commit block timestamp after nonce 20 and zero after nonce 21.

Paid 8.000021 registrar test USDC and 1636971552706 wei in fees. No resolver repair, tenant onboarding, funding, or settlement was part of this batch.

## Dedicated registrar grant

The separately approved [role grant](https://sepolia.etherscan.io/tx/0x286edbe82ed89328519e26913e609897cc64e1a2f70852cf9fe010fe889e094d) mined at Sepolia block `12281944`. PublicNode and Tenderly confirmed at 2026-12-06T11:16:14.261Z using Node 24.19.0 and viem 2.58.10: same canonical receipt, owner nonce `22`, zero value, and `roles(0, 0x35027Ab996bbc273704a89bECa70AFa1EbC03785) == 1` on the namespace registry. To reproduce, use the linked hash with `getTransaction` and `getTransactionReceipt` and read `roles(uint256,address)` and the registrar ETH balance at the receipt block on both RPCs listed above. Calldata hash `0x536f0ed123e0ba3b7f1b9891fe134beb2614b22120393ba550ccdb720ffe4c79`; approved manifest SHA-256 `0e038aa5749c6002d0776721145008539a59a0986a0e2b4fa5d6067fe07eba0f`. Gas used `153345`; fee `251852907930` wei. The registrar balance was zero; the grant did not fund it or register any exporter.

## Dedicated registrar gas funding

The separately approved [gas transfer](https://sepolia.etherscan.io/tx/0xb2e500949394dbf9569ce0afc7cc78a52a93ec0c98b7e99af95d01de08b54792) mined at Sepolia block `12281957`. PublicNode and Tenderly verified the original envelope, canonical receipt and recipient balance at 2026-12-06T11:18:52.082Z, using Node 24.19.0 and viem 2.58.10. To reproduce, use `getTransaction` and `getTransactionReceipt` for the linked hash and `getBalance` for `0x35027Ab996bbc273704a89bECa70AFa1EbC03785` at the receipt block on both RPCs. The balance rose from zero to `100000000000000` wei. Gas used `204600`; fee `298288386000` wei. The final exact simulation succeeded at block `12281956`. The earlier 21000-gas simulation failed and was not broadcast. Approved manifest SHA-256 `09f4bdd9a45fa48a849db24dadaeda657d27a166b0ab15a5282eb93a5887a641`. No exporter registration or funding for settlement was sent.

## Unsigned registrar and exporter rehearsals

At 2026-12-06T10:57:53.093Z, `SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com node invoice-financing/public/namespace.cjs 0x00000000000000000000000000000000000000A1` verified the registered bindings at block `12281866` and estimated an unsigned grant of registrar role `1` from the namespace owner. The preview reported zero transaction value, nonce `22`, gas limit `189460`, and maximum gas cost `18946000000000` wei. This was a fixture address, not an operational registrar or approval to broadcast. `node --test invoice-financing/public/namespace.test.cjs` passed three tests, including refusal of broader roles and an expired or mismatched namespace.

At 2026-12-06T11:08:32.382Z, an unsigned rehearsal used `planExporterNamespace` with label `onboarding-rehearsal`, the namespace owner as the fixture exporter, and the above fixture registrar. The fixture overrode only the registrar's role read from its live value `0` to `1`. At PublicNode block `12281916`, the canonical factory `predictProxyAddress` returned `0x0526885007B50f95B128A7e106189a4d1172e538` for the registry and `0x7067a5F92d804d1f7d88503E73fA4dd72fD67f94` for the resolver. Both matched independent `simulateContract` calls to `deployProxy` at the same block, using the wallet plans' exact decoded arguments. The original local CREATE2 formula did not match and is not used. No operational role was granted, no exporter was registered and neither proxy was deployed.
