# Release

A release is a sequence of reversible steps with a check after each. Use
[`../templates/release-checklist.md`](../templates/release-checklist.md).

## Before you touch anything

1. **Is something already shipped or submitted?** If yes: tag that exact commit, record the tag in the docs, and do new work
   on a branch with its own preview. Move the live thing only when the owner says so.
2. **What does the owner want promoted?** "Merge", "publish" and "deploy" are three separate approvals unless they said all three.
3. **License, secrets and size:** a LICENSE file exists; a secrets scan of the tree and the diff is clean
   ([`../scripts/secrets-scan.sh`](../scripts/secrets-scan.sh)); no large binaries were added by accident.

## The sequence

1. **Version.** Bump every place the version lives together (manifests, dependency ranges between your own packages,
   in-code constants, generated docs, lockfile). Rebuild and retest at the new version.
2. **Merge** through a pull request with a body that says what changed and what was checked. Confirm the default branch
   now contains the files.
3. **Publish packages** in dependency order, after a **dry run** that you read. Use a throwaway credentials file outside the
   repo; delete it after. Expect a propagation delay before the registry serves the new version; poll its API.
4. **Deploy.** Preview first when you can. Then production. Read the URL it reports and confirm the right alias moved.
5. **Check from a clean start,** as a stranger would: install the published packages into an empty directory and run them;
   open the live site in a real browser; follow the README commands in a fresh clone.
6. **Record** versions, commit ids, URLs and the date in the handoff and in the repo's docs.

## Staleness you will meet

| Where | Symptom | Fix |
|---|---|---|
| CDN or raw file hosts | an old file for several minutes | link to a commit id, not a branch |
| Package registry | new version not visible for minutes | poll the registry's JSON; do not trust a cached "not found" |
| Browser cache | an old page | hard reload or a fresh browser profile in automation |
| Build tools | a stale build | remove the output directory and rebuild |

## Rollback

Know the way back before you go forward: the previous tag, the previous deployment id, the previous package version
(deprecate rather than delete), the branch with the old files. Say which one in the report.

## Third-party limits

When a CI service, a paid tier or an account setting blocks a step, say exactly what it said, do not hide it, run the same
checks locally, and put the local results next to the red mark in the README.
