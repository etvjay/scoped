# Public tenant settlement, Sepolia fork

Verified at 2026-12-06T10:30:27Z, Forge 1.7.1, Solidity 0.8.28, uncommitted workspace. From the workspace root, set `INVOICE_PROOF_DIR` to the matching development proving artifacts for the reference verifier, then run:

```sh
FOUNDRY_SRC=invoice-financing FOUNDRY_TEST=invoice-financing/test \
  ./node_modules/.bin/forge test --via-ir --optimize --ffi \
  --fork-block-number 12281608 --fork-url https://sepolia.gateway.tenderly.co \
  --match-contract 'PublicTenantCloseTest|InvoicePayoutTest|ENSAuthorityTest|SandboxRecoveryTest' -vv
```

The tenant tests first failed because the new contract was missing. The initial implementation run exposed a constructor stack-depth problem and a fixture signer that had code on Sepolia; the final test uses distinct fork-only signer keys. No keys or proof inputs are needed from live wallet credentials.

```text
[PASS] testAncestorRebindingAndExporterExpiryFailClosed()
[PASS] testExporterNameResolvesThroughENSv2()
[PASS] testRotationAndCrossTenantIsolation()
[PASS] testScopedProvisionerCannotReplaceAnOnboardedExporterOrDelegate()
[PASS] testBringYourOwnFreshPairClosesAfterRotation()
[PASS] testSandboxFreshPairClosesAfterRotation()
[PASS] testConsumedQuoteCannotReclaim()
[PASS] testRecoverOnceAfterExpiryOnlyToTreasury()
Ran 4 test suites: 11 tests passed, 0 failed, 0 skipped
```

On the fork, the canonical ENSv2 factory creates the tenant registries and resolver. The public Universal Resolver reads the sample exporter address. A root subregistry rebind or expiry of the exporter name returns zero even while the delegate remains registered. A distinct settlement instance rejects the first instance's quote signature. The first pairing's authorized caller and current delegate consume its tested quote and invoice tag, and the exporter receives exactly 1 test USDC through the actual v3 router and the reference deployed verifier.

The registrar-only provisioner can register a new exporter, but cannot unregister it, switch its subregistry, or unregister its delegate. The two governed journeys mint fresh official Bloxchain accounts in isolated fork tests, configure guard and role policy, and fund them from the lender owner or a separate treasury fixture respectively. Each stale acceptance produced internal status 6 without payout or consumption; each replacement paid 1 test USDC and consumed the same quote and proof. These tests impersonate transaction senders; they do not exercise a hosted onboarding or treasury service.

The reclaim tests use the canonical WETH token and official Bloxchain account, with a fixture for the settlement's quote-consumed state. The keeper cannot reclaim early, twice, or after a consumed quote, and the lender agent cannot call recovery. The permitted transfer went only to the fixed treasury. PublicNode returned archive errors for new slot reads; Tenderly at the same pinned block completed all tests. No chain write was broadcast.
