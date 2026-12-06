#!/usr/bin/env bash
# Run a command, print its exit code and wall-clock seconds, and keep going. Use it to time the commands you put in a README.
# Usage: timed.sh <command...>     Example: timed.sh npm test
s=$(date +%s); "$@"; rc=$?; e=$(date +%s)
echo "--- exit $rc in $((e - s)) s: $*" >&2
exit $rc
