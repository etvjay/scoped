# Fresh Sepolia provisioning staging

December 6, 2026 UTC, release branch `scoped/self-serve-release`, Node
24.19.0. No transaction was signed or sent in these checks.

```sh
SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com \
SEPOLIA_SIM_RPC_URL=https://sepolia.gateway.tenderly.co \
  node invoice-financing/public/check-provision-previews.cjs

SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com \
SEPOLIA_SIM_RPC_URL=https://sepolia.gateway.tenderly.co \
  node invoice-financing/public/initial-bundle.cjs /absolute/address-only-profile.json
```

At block 12283871, both RPCs reported the same block hash. PublicNode's
explicit 100,000,000-gas call reverted, but its call without an explicit
gas limit returned the predicted address. Tenderly returned the same
predicted address with the exact limit. At 18:40:32 UTC, the split-reader
probe passed two ENS proxy simulations, the exact-gas mint simulation,
and a v3 quote of 4,724,134 raw test USDC for 0.0001 WETH. The simulator
checks chain ID and canonical block agreement before using a second RPC.

Fresh staging at block 12283930 (hash
`0x285898152757017db67575c22736b2a2471a324c12b9816c1b13436d9367341d`)
simulated two proxy deployments and the official mint for each of two
fresh, isolated profiles. The first attempt returned “Requested resource
not found”; this repeat completed with `ready: false` because all four
initial signing addresses had zero ETH.

| Path / signer | Nonces | Maximum initial Sepolia ETH |
| --- | --- | ---: |
| BYO exporter `0x71069028a65c33555B35b639522B5eC9DBb1D729` | 0, 1 | 0.005073630 |
| BYO lender owner `0xF5C272F0A1De0e6e4fcCF39Ea12CbeE72071Adf7` | 0 | 0.002 |
| Sandbox exporter `0x7238306805e19b6102bE2a06D7387Af218F7BB11` | 0, 1 | 0.005087146 |
| Sandbox lender owner `0xDF54b40993F870334891B9a04547a02b69FaCC47` | 0 | 0.002 |
| Total | | 0.014160776 |

The exact unsigned reviews are in
`/tmp/scoped-fresh-release.vycNgl/initial-verified.json` on the staging
host. They contain no signing keys. This is a point-in-time gas bound
for only the first six writes; it excludes top-up fees, registration,
settlement, policy, funding, appointment and close. Re-stage after
funding to verify live nonces and caps. No fresh deal or payout exists yet.

## Mined December 6, 2026

The four reviewed top-ups from `0x687428a6fC5dCfE76eE602373b4960035fe2D8e3`
mined at blocks 12283957, 12283959, 12283961 and 12283963 with independent
receipt and balance checks. PublicNode rejected an explicit-100M-gas
`eth_call` for the first proxy while Tenderly accepted it at the same
block, so the six writes were repriced to the reviewed manifest at block
`12283969` (`0x669c81bfbb42ea8c98b2a97e02ce47e6c52db706f531fc8130864960f3c3da57`):
proxy fee caps at `maxFeePerGas` 100000000 with tip 1000000 and the mint at
20000000, for a total ceiling of 0.004509443 test ETH.

| Write | Address | Block | Transaction |
| --- | --- | ---: | --- |
| BYO registry proxy | `0x37Fd523b2d39a8118e9DB0030d7E2e1507d1043D` | 12283971 | `0x270caff4ccee2bc26dc4adfd489fbeba986deda2fd1c286094b7840e3d09d68e` |
| BYO resolver proxy | `0xfDAdC42B83CbA23A186472951dE4078d63c7Cb73` | 12283981 | `0xed59478f83fa342d7adf579cdfffb6122165ae85273da32a99399db5f501d4eb` |
| BYO governed mint | `0x6a117FA47030b447CFcCE5Fe10118f8D25235310` | 12283985 | `0x5ccc6fbfe96f3463b624acecc161a74399d829158ad0a77b0c8ea580e6dc85dc` |
| Sandbox registry proxy | `0xa5fa5B90286C91bB3FA12fd673C4930ef01e247E` | 12283987 | `0x5db110abf298ea7681fd0ddf833a3c68adab550e78294046275b8c45ca7cc167` |
| Sandbox resolver proxy | `0xCe9a4d75208e21d8c4b100ad9Cd740Dd31FE5948` | 12283989 | `0xfa5b5d359536a834ac591c46eda27f343aa9a5cb286157e83d1d691abf298e1b` |
| Sandbox governed mint | `0x73343A6816D33DFdF833Dd74d8263a3D61e5FF43` | 12283992 | `0x0559cf443ccb015c2598d34b146d8da7cc449f66f4c392eb7eb4ca87339955ca` |

Each original receipt was verified on PublicNode and Tenderly: proxies
hold the expected implementation slot, governed accounts carry the
reviewed owner, broadcaster, recovery and 86400 s timelock, and the
registered pairing IDs match the deterministic predictions. Resolver
effects were re-verified with a paced read-only transport after Tenderly
rate-limited one verification burst. No settlement, policy, allowance,
funding, appointment or close has run for these fresh profiles yet.

## Registered December 6, 2026

The dedicated registrar `0x35027Ab996bbc273704a89bECa70AFa1EbC03785` registered
both fresh labels on the ENSv2 app registry
`0x31Afe028210b32cc40E3cd77E252bd345d0b1864` with zero value, fee caps
2 gwei max / 1 gwei tip, and the reviewed estimate-times-1.2 gas envelope.
The first broadcast attempt planned both labels, but Tenderly rate-limited
the BYO simulation after the nonce had already advanced: the BYO register
had mined from that attempt, so the worker's nonce pin correctly refused
the stale sandbox step. The mined BYO hash was recovered from Blockscout
and its on-chain effect verified before the sandbox retry, which the
worker re-planned at nonce 5 and broadcast separately.

| Label | Owner (exporter) | Block | Transaction |
| --- | --- | ---: | --- |
| `byo-6ab9cb07e9f9` | `0x71069028a65c33555B35b639522B5eC9DBb1D729` | 12284040 | `0x5745e448f6def980516ac54447f368c35108daf29b85149f897446b396443d0c` |
| `sandbox-a9ccea9ec950` | `0x7238306805e19b6102bE2a06D7387Af218F7BB11` | 12284079 | `0x08e6e91ce8d52b70a9ade5c25914e373268ac48d2cdf3b099e068c85ecd3ef19` |

Both effects were verified on two independent RPCs with
`findOwner(label)` / `findExpiry(label)` on the app registry: BYO owner
and expiry 1804359953 matched on PublicNode and 1rpc; sandbox owner and
expiry 1804360504 matched on PublicNode and Tenderly. Registrations run
under the approved bundle authorization; ledger rows
`public-invoice-fresh-registrations-mined` and the two fresh registration
deployment rows record the same hashes.
