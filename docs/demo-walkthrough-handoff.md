# Handoff: Scoped demo walkthrough video

**For:** the next agent. **From:** the session that built and submitted the project.
**Date:** 2026-12-06, written ~16:30 UTC. **Deadline:** ETHGlobal Agentic Markets submission closes 17:00 UTC today.

## Mission

Create the **2–4 minute demo walkthrough video** for the ETHGlobal submission ("Upload demo video"
checklist item). Build it on top of the existing 90-second AI explainer in `agent-explainer/` —
reuse its voice, music, captures, and design system — and extend it into a walkthrough of the live
demo. Submission rules (verified against the dashboard):

- Video must not exceed 4 minutes. **Sped-up video disqualifies** — manually verified, so every clip
  plays at real recorded speed.
- Repo is public and must stay verifiable: https://github.com/etvjay/scoped (evidence pushed in commit `ad8351a`).

The already-rendered 90 s explainer (`renders/give-the-agent-the-task.mp4`, verified H.264 1080p30 +
AAC, 90.000 s, 4.4 MB) is uploadable as-is if time runs out. The walkthrough is the better submission
because judging round 1 scores "video presentation and quality" and "project live demo quality".

## Product in one paragraph

**Scoped** — agents can complete tasks, finances, and deals that depend on sensitive data without
being handed that data or excessive authority. "Give the agent the task. Keep control." Proof of a
condition (Groth16 ZK proof that an advance is ≤80% of an invoice's face value, without revealing the
value) is separate from narrow, revocable permission (Bloxchain governed account + ENS delegation).
Worked example: invoice financing on Sepolia. Tagline: "Replace the agent, keep the deal."

## Verified current state (all checked 2026-12-06)

| Item | State |
| --- | --- |
| Production UI | https://invoice-financing-demo.vercel.app/ (+ `/demo.html`, `/receipt.html`), 200 OK |
| Explainer render | `agent-explainer/renders/give-the-agent-the-task.mp4` — 90.0 s, 1920×1080, 30 fps, H.264 + AAC |
| 75 s variant | `agent-explainer/renders/give-the-agent-the-task-75s.mp4` — same specs, 75.0 s |
| Repo | https://github.com/etvjay/scoped public, `origin/main` at `ad8351a`, evidence + demo scripts pushed |
| On-chain anchors (Sepolia) | rejected over-limit action block 12281469; allowed advance payout block 12281470 |
| MCP endpoint | https://invoice-mcp-production-00f5170d.up.railway.app/mcp (read-only) |
| Temporary asset tunnel | https://manitoba-further-announce-customized.trycloudflare.com (ephemeral, serves `scoped-assets/`; dies with the supervisor process) |

## Asset inventory (absolute paths)

- `/root/agentic/agent-explainer/` — the HyperFrames project. Read its `AGENTS.md` FIRST (HyperFrames
  contract: `data-start` on every timed element, one paused root timeline per composition on
  `window.__timelines`, deterministic JS only — no `Date.now()`, `Math.random()`, or network).
  - `index.html`, `compositions/`, `film.cjs`, `film.css` — the 90 s film
  - `SPEC.md` (approved storyboard), `REVIEW.md`, `RECUT.md` (notes for the 75 s variant)
  - `assets/audio/voice-1..7.wav` — normalized voice takes; `timing.json` — placements, take order **3 2 7 6 5 4 1** (takes are out of numeric order on purpose)
  - `assets/audio/score.wav` (music bed, fades at 65.9 s, resumes 70.5→89.3), `switch.wav` (click at 54.24 s), `tail.wav`
  - `assets/capture/{advance,denial,inspect,payout,receipt,rotation}.png` — six real UI capture panels
  - `assemble-audio.py` — rebuilds voice track: `python3 assemble-audio.py <tmpdir> 3 2 7 6 5 4 1`
  - `capture.cjs` — re-captures UI panels; `verify-export.py` — export gate (see Verification)
- `/root/agentic/scoped-submission-assets/` — brand: `scoped-logo.png` (1024²), `scoped-cover.png`
  (1920×1080), editable `*.html` sources, `screens/` (16 fresh production screenshots, dark/light × 390/1440)
- `/root/agentic/evidence/` — sanitized evidence records (stage A/B, delegate review, ENS record review)
- `/root/agentic/docs/agentic-markets-submission-draft.md` — submission text draft

## Voice, music, tooling

- Voice: HeyGen voice **Wade**, id `a3a4aa242aaf431ea8ec2c4b3bb332fa`, via the HeyGen MCP
  (`create_speech`). New walkthrough lines: synthesize with the same voice, then extend
  `timing.json` and re-run the assembler.
- Music/SFX already downloaded; catalog IDs in session history were Astral `09d31f47…` (bed) and
  click `eada0ef7524f3144`. **Caveat:** music catalog distribution rights were never confirmed —
  flag it if the video will be distributed beyond the ETHGlobal submission.
- HyperFrames launcher (pinned 0.10.15):
  `node /root/.local/share/invoice-hyperframes/node_modules/hyperframes/dist/skills/hyperframes/scripts/plugin-cli.mjs --cli-version 0.10.15 <cmd>`
- Required env for every CLI call: `DO_NOT_TRACK=1`, `HYPERFRAMES_CHROME_PATH=/snap/bin/chromium`,
  `HYPERFRAMES_FFMPEG_PATH=/usr/bin/ffmpeg`, `HYPERFRAMES_FFPROBE_PATH=/usr/bin/ffprobe`
- Preview: `preview --background` per the project AGENTS.md (was on port 3017, local only); verify with `preview --status`.

## What the walkthrough must show

Real UI, real captures — never retyped or faked screens. Suggested spine (keep total 2:00–3:30):

1. Cold open on the cover/brand, one-line problem (reuse explainer opening takes).
2. Live UI: home → `/demo.html` replay walkthrough → outcome view → `/receipt.html`.
3. The on-chain receipts: point at the **rejected** action (block 12281469) and the **allowed**
   payout (block 12281470) on Sepolia — this pairing is the ParticleCS/Bloxchain claim.
4. ENS: agent names resolving on Sepolia, delegation/revocation ("replace the agent, keep the deal").
5. Close: cover card, demo URL, repo URL.

## Workflow and verification

1. Invoke the HyperFrames skill per `agent-explainer/AGENTS.md` before editing compositions.
2. Edit, then `npm run check` (lint+runtime+layout+motion+contrast) — fix all errors; snapshot edited
   moments (`snapshot --at <s>`) and look at the frames before rendering.
3. Render, then gate the export: `python3 verify-export.py` must pass — H.264 1080p30, 2700-frame
   class, AAC, duration as designed, loudness −19…−13 LUFS, true peak ≤ −1 dBTP.
4. Re-probe with ffprobe and record numbers in `REVIEW.md`; update `HANDOFF.md` when done.
5. Deliver the mp4 path for dashboard upload. Do not submit any form yourself.

## Open items / decisions for the human

- Whether the dashboard gets the walkthrough (preferred) or the 90 s explainer (safe fallback).
- Uniswap prize: only claim after a real Sepolia swap is mined (see repo `uniswap-approval.pWMhwF.json`; the current executed path is a labeled fixture). A root `FEEDBACK.md` + sponsor feedback form are also required for that prize.
- Stage B/C on-chain work (rotation demo, fresh payouts) is **not authorized** — no broadcasts without explicit human approval.
