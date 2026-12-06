# Reusable skills: install

Three stack-independent skills that work together. A skill is a folder with a `SKILL.md` (front matter `name` and
`description`, then instructions) and optional `references/`, `templates/` and `scripts/`.

| Skill | Use it to |
|---|---|
| `build-e2e` | build anything end to end: scope, plan, build, verify, release, hand over |
| `design-system` | create, apply and check a design system: tokens, themes, components, accessibility, writing |
| `web-ui-build` | build, check and publish a web UI: structure, flows, the check ladder, preview-first deploys |

Install:
- **Kiro:** copy the three folders into `.kiro/skills/` (project) or the user skills folder.
- **Claude Code:** copy them into `.claude/skills/` or `~/.claude/skills/`.
- **Any other agent:** paste each `SKILL.md` into its rules file (for example `AGENTS.md`) and keep the folders beside it so
  relative links work.

The scripts need Node (and bash for two of them). The browser script also needs `playwright-core`, a Chromium and, for the
accessibility run, `axe-core`. Quick tests:

```bash
bash build-e2e/scripts/secrets-scan.sh .
node build-e2e/scripts/link-check.mjs <built-site-dir>
node design-system/scripts/check-tokens.mjs design-system/templates/tokens.css <dir-to-scan>
node design-system/scripts/contrast.mjs "#767676" "#ffffff"        # 4.54:1, passes AA
node web-ui-build/scripts/ui-smoke.mjs --dir <built-site-dir> --paths "/" --widths 1440,390 --themes light,dark
```
