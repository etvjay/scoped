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
