# Scoped two-minute walkthrough verification

**Checked:** 2026-12-06 16:50:24 UTC, local media worktree on `ad8351a`.
**Toolchain:** HyperFrames 0.10.15, FFmpeg/ffprobe 8.1.2, Chromium
158.0.8127.88, Python 3.14.8, Node 24.19.0.

**Local deliverable:** `agent-explainer/renders/scoped-demo-walkthrough.mp4`.
SHA-256: `ed9e9c7190c49547d06e5c9edc3b825e1cf189b3aed0a066abfdc62ff391afd0`.
The MP4, source media, editable timeline and contact sheets are local
and ignored by Git. Nothing was uploaded, submitted or broadcast.

## Media checks

| Procedure | Expected | Observed |
| --- | --- | --- |
| Run `node capture.cjs` in `agent-explainer/walkthrough/` with the installed Puppeteer Core, as documented in its README. | Production replay loads; controls advance through the expected states; the same fingerprints persist; both receipts link to the matching explorer transactions. | Exit 0 on rerun after disabling Chromium caching. All captures, outcomes, fingerprints, receipt links, and the separate ENS evidence table passed. The initial run failed when revisiting the checkpoint returned HTTP 304 rather than 200. |
| Run pinned `check --json` and `snapshot --at 1,7,16,25,32,40,49,52,57,65,72,79,87,94,102,109,115`. | Zero composition errors and visible, legible content across all shot midpoints. | Zero errors; 18 preview frames reviewed. Nonblocking warnings covered root timeline structure and duplicate discovery of a reused still, deliberate holds, and small supporting labels. No runtime, layout, motion, contrast, or audio warnings. |
| Run pinned `render --fps 30 --quality looks --workers 2 --format mp4 -o ../renders/scoped-demo-walkthrough.mp4` from the same directory. | 3,600 rendered frames and a local MP4. | Exit 0; render reported frame 3,600/3,600 and completion. Twelve frames decoded from the resulting MP4 were visually reviewed, including the denial, payout, paired receipt, ENS records, and final links. |
| From the workspace root, run `python3 agent-explainer/verify-export.py agent-explainer/renders/scoped-demo-walkthrough.mp4 120` and probe streams with `ffprobe`. | 120.000 seconds, 1920×1080 at 30 fps, 3,600 H.264 frames, AAC, −19 to −13 LUFS, peak no higher than −1 dBTP. | Exit 0; all format gates passed. 7,521,145 bytes, −17.73 LUFS, −1.80 dBTP. |
| Run `python3 agent-explainer/walkthrough/verify-voice.py agent-explainer/renders/scoped-demo-walkthrough.mp4`. | Every third of each original Wade take correlates above 0.98 at its original sample positions; quiet gaps measure at most 0.001 full scale. | Exit 0; worst correlation 0.999869 and zero measured gap peak. Only narration was placed; music and effects were not used. Audio was not auditioned by ear. |

## Claim-to-evidence map

- **Signed advance, private invoice (0:30–0:48):** production `/demo.html`
  shows a signed 1 test USDC advance and a verified proof. The published
  [reference proof check](../invoice-financing/public/README.md) describes
  the Groth16 evidence and the 80% bound. The invoice is synthetic.
- **Revoked versus permitted close (0:48–1:39):** production `/receipt.html`
  shows both historical outcomes. On December 6 at 16:48:22 UTC,
  `SEPOLIA_RPC_URL=https://sepolia.gateway.tenderly.co node invoice-financing/public/check-reference-execution.cjs`
  exited 0: [denied close](https://sepolia.etherscan.io/tx/0x2345a43e6931a865c41ab389bf7a06930a41fd8bd8738467d30f9a3857784a22)
  at block `12281469`, Bloxchain internal ID 4/status 6; [settled close](https://sepolia.etherscan.io/tx/0x315ed634740a63e11dd2f7ed39ce3eb54e600e90c5326fc7cc21d6a36a401c22)
  at block `12281470`, internal ID 5/status 5 and 1,000,000 raw test USDC.
  The same check matched the SDK envelope and rejected a mismatched expected advance.
- **ENS discovery is separate from authority (1:39–1:52):** the film
  shows the [public ENS record evidence](public-invoice-ens-record-review.md)
  and the [read-only MCP checkpoint](https://invoice-financing-demo.vercel.app/demo.html#byo).
  At 16:49:00 UTC, the Tenderly Sepolia reader confirmed chain `11155111`.
  On pinned block `12282773`, the repo's `sepoliaReaders` adapter returned
  `0xc0cfB542975b3c178B6344924608A1dD27c8abB5` for `agent-a.invoice-financing-sandbox.eth`
  and `0x6297ACe4dBA32BF36EbE171D33EE717386538A33` for `agent-b.invoice-financing-sandbox.eth`.
  Both names returned the same
  [MCP endpoint](https://invoice-mcp-production-00f5170d.up.railway.app/mcp).
  This is evidence of discovery, not a new payout or a deployment.

AI attribution: Factory Droid assembled the timeline, operated the
read-only browser and chain checks, and rendered the export. The seven
narration takes were generated with the provisioned HeyGen Wade voice.
