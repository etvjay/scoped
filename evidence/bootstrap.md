# Local bootstrap evidence

Observed at `2026-12-06T05:21:17Z` on the initial workspace with Python `3.14.8`.

| Command | Observed |
| --- | --- |
| `python3 -m unittest discover -s tests -v` | Exit 0. `Ran 7 tests`, `OK`. Tests cover empty and complete fixtures, missing deployment identifiers, malformed rows, unsafe local artifact paths, duplicate IDs, non-UTC timestamps, and simulated checks that cannot prove deployment. |
| `python3 scripts/check_evidence.py` | Exit 0 on the initial empty ledger. `Ledger structure valid: 0 checks, 0 deployments recorded. Chain state not checked.` Adding these records increases the check count, not the deployment count. |
| `git rev-parse --is-inside-work-tree` | Exit 0, `true`. |
| `droid plugin list --scope project` | Exit 0. `superpowers@superpowers@22f0b463` was `Enabled`, scope `project`, revision `22f0b463e7a5`. This checks installation, not automatic skill loading in an already open session. |

No application or chain deployment was attempted. There are no project contract addresses or transaction IDs to report.
