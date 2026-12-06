# Public Invoice Catalog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make the read-only MCP useful for explicitly published synthetic Sepolia deals without copying an operator database to Railway.

**Architecture:** Export individually selected verified deals through the existing `agentContext` projection plus the exporter ENS name. Parse and validate an explicit JSON catalog at startup. Reuse the existing agent API and read-only Sepolia ENS adapter; never connect the public service to the operator journal or a signer.

**Tech stack:** Node 24.19.0, viem 2.58.10, MCP SDK 1.32.2.

**Spec:** [Public invoice financing](../specs/2026-12-06-public-invoice-financing-design.md).

- [ ] Test that `projectPublicDeal(deal)` drops non-public fields and `loadPublicCatalog(entries)` rejects extras, duplicate IDs and changed quote terms.
- [ ] Test the real MCP endpoint with a synthetic fixture. Verify quote and proof, pinned live-reader semantics via a fixture reader, tenant mismatch, rotation without quote or proof changes, and no close submission or misleading execution status.
- [ ] Add the local export CLI, an explicit deploy allowlist and local `npm start` smoke check. Verify the runtime archive contains neither the SQLite stores nor any secret-bearing file.
- [ ] Record what still requires a fresh deal and separate publication authorization. Do not publish a fixture or mutate ENS.
