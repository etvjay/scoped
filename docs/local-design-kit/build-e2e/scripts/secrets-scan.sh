#!/usr/bin/env bash
# Scan a directory (default: the current one) and optionally the git history for secrets. Exit 1 if anything is found.
# Usage: secrets-scan.sh [dir] [--history]
# Patterns: npm, Vercel, GitHub, Slack, AWS, Stripe-style tokens, PEM private keys, and PRIVATE_KEY=0x... assignments.
set -u
DIR="${1:-.}"; [ "${1:-}" = "--history" ] && DIR="."
HIST=0; for a in "$@"; do [ "$a" = "--history" ] && HIST=1; done
PAT='(npm_[A-Za-z0-9]{30,}|vcp_[A-Za-z0-9]{30,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|xox[baprs]-[A-Za-z0-9-]{20,}|AKIA[0-9A-Z]{16}|sk_(live|test)_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|(PRIVATE_KEY|SECRET|TOKEN|API_KEY)[A-Z_]*=("|'"'"')?(0x)?[A-Fa-f0-9]{40,})'
found=0
hits=$(grep -rIEn --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=lib --exclude-dir=out --exclude-dir=cache -e "$PAT" "$DIR" 2>/dev/null | head -20)
if [ -n "$hits" ]; then echo "POSSIBLE SECRETS IN THE TREE (values hidden):"; echo "$hits" | sed -E 's/(:[0-9]+:).*/\1 [match hidden]/'; found=1; fi
if [ "$HIST" = 1 ] && [ -d "$DIR/.git" ]; then
  h=$(git -C "$DIR" log --all -p -G"$PAT" --pretty=format:'%h %s' 2>/dev/null | grep -E '^[0-9a-f]{7,} ' | head -10)
  if [ -n "$h" ]; then echo "POSSIBLE SECRETS IN HISTORY (commits):"; echo "$h"; found=1; fi
fi
[ "$found" = 0 ] && echo "no secrets found in $DIR$( [ "$HIST" = 1 ] && echo ' (tree and history)')"
exit $found
