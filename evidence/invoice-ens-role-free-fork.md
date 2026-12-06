# ENSv2 delegate rotation on a Sepolia fork

Run from the workspace root:

```sh
FOUNDRY_SRC=invoice-financing FOUNDRY_TEST=invoice-financing/test ./node_modules/.bin/forge test --via-ir --optimize --fork-url https://ethereum-sepolia-rpc.publicnode.com --fork-block-number 12281260 --match-contract LiveENSDelegateTest -vv
```

Forge 1.7.1, Solidity 0.8.28, uncommitted workspace, `invoice-financing/test/LiveENSDelegate.t.sol`. The test uses the actual attached UserRegistry, not a substitute proxy. The exporter is impersonated only on the local fork. Agent addresses are test fixtures.

Expected and observed: the exporter registered Agent A without granting any ENS roles, Agent A's unregister call reverted with `EACUnauthorizedAccountRoles`, the exporter unregistered the child, and the exporter registered Agent B. The earlier register-and-transfer approach carried child roles to the new owner and was not used.

```text
[PASS] testExporterCanReplaceRoleFreeDelegateOnLiveRegistry() (gas: 207492)
Suite result: ok. 1 passed; 0 failed; 0 skipped
```

At 2026-12-06T08:51:05.616Z, a separate live gas estimate for the exact unsigned Agent A plan returned 394626 gas. This was not a live registration, denial, or rotation.
