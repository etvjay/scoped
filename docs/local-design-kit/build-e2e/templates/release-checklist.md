# Release checklist

- [ ] Owner approved: merge / publish / deploy (each one)
- [ ] Anything already shipped is tagged: `<tag>` at `<commit>`
- [ ] All tests pass from a fresh run (counts: ...)
- [ ] Version bumped everywhere it lives; lockfile and generated files rebuilt
- [ ] LICENSE file present; secrets scan clean (`scripts/secrets-scan.sh`)
- [ ] PR opened with a body (changes, checks, unchanged); merged; default branch contains the files
- [ ] Packages: dry run read; published in dependency order; registry shows the version
- [ ] Deployed; the alias points at the new deployment
- [ ] Clean-start checks: install from the registry into an empty directory and run; live site in a real browser (text, console, phone width); README commands in a fresh clone
- [ ] Links given to the owner downloaded and compared
- [ ] Temporary credentials files deleted; the owner told to revoke tokens
- [ ] Rollback known: previous tag / deployment / version = ...
- [ ] Docs, README and the handoff say what changed and what was not changed
