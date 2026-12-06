# Invoice demo: Wrackline design adaptation

## Intent

Match the supplied reference's hierarchy, layout and interaction style
across the landing page and the guided replay. Preserve the invoice
product and the recorded Sepolia evidence. Neither Wrackline nor the
walkthrough tagline is the product name.

## Decisions

| Reference | Invoice implementation |
|---|---|
| Framed night scene, pins, floating watcher panel | Original static moon and shoreline, three receipt anchors, recorded quote/proof panel |
| Floating pill nav, bento tiles, dark footer | Shared landing/receipt chrome, task tiles, evidence and limits |
| Sidebar, task header, proof cards, timeline | Wallet-free replay workspace, collapsible navigation, user-driven step rail and fixed deal evidence |
| Canonical theme and motion tokens | Exact token blocks, local Geist and Geist Mono, dark by default, remembered theme and Calm water |
| Live chain reads and write controls | Not adopted. The historical receipt supplies the quote and transaction evidence. Fresh BYO checkpoint remains a separately labeled recorded preview. |

A color-only change leaves the same generic composition. A literal copy
would conflate products and suggest live behavior. The adaptation keeps
Wrackline's layouts without reusing its identity, mascot, or WebGL scene.

## Acceptance

- Inspect the live reference and final landing/app in Chromium.
- Run the canonical token check and confirm 1440×900 and 390×844 in both themes.
- Open the replay from the landing, advance by keyboard, test Back and Restart,
  expand fingerprints, and open the verified receipt from the final step.
- Verify no CSP errors, external requests, horizontal overflow, or axe
  findings in the four browser combinations.
- Verify theme and Calm water survive reload, reduced motion stops the
  current-step pulse, and the receipt works without JavaScript.
- No hosting update, publication, transaction, or new chain claim.
