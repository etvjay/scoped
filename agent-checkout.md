# Agent checkout authorization spike

An independent seller verifies that an issuer approved a specific purchasing
agent and order. The reference contract records authorization, not payment or
legal compliance. No existing five-sponsor CLI code is changed.

## Run locally

Use the workspace's pinned Node, npm and Foundry. From the workspace root:

```sh
npm ci --ignore-scripts
FOUNDRY_SRC=fixtures FOUNDRY_TEST=fixtures npm exec -- forge test --evm-version cancun --match-contract AgentCheckoutTest
```

The Foundry suite creates two seller gates where needed, signs synthetic permits
with a test issuer, and checks that only the bound signer can consume the
approved order once. It also checks expiry, unauthorized revocation and
issuer revocation. No RPC, live credentials or faucet are needed for these tests.

## Integration boundary

- The seller must compute an unambiguous, salted order digest covering its
  exact SKU, quantity, price, currency, corridor, policy version and order nonce.
  The reference contract only receives the digest. It cannot check those inputs.
- The permit's EIP-712 domain includes chain ID and gate address. Its message
  binds the agent signer, opaque credential reference, exact order hash and
  expiry. The agent pays transaction gas. Issuer revocation is prospective,
  public, and does not undo an accepted order. The seller application must
  wait for its chosen confirmation threshold and reconcile by order digest.
- Keep business records and order details off-chain. A high-entropy credential
  reference avoids revealing the source document but is still linkable if reused;
  agent address and transaction timing are public. There is no ZK in this spike.
- Before remote use, add a viem checkout client, design the credential trust
  and revocation policy with a seller, and verify compiler and signer behavior on
  Sepolia. No contract has been deployed for this proposal. Do not use existing
  wallet keys or real business records in the demo.

## Next implementation gate

Replace the issuer's per-order signature with a proof from a previously
issued credential plus a separately revocable business delegation. The proof
must bind the seller, order, policy, agent key, expiry and single-use tag to a
current issuer trust and revocation state. Benchmark proof generation and gas
before committing to a circuit or proof system. Do not connect payment or
fulfillment until the seller can independently reconcile authorization,
payment and fulfillment as separate events.
