#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
case "${1:-}" in /*) ;; *) echo 'Pass a new absolute output directory' >&2; exit 2;; esac
umask 077
mkdir "$1"
d=$1
s=./node_modules/.bin/snarkjs
./node_modules/.bin/circom2 invoice-financing/invoice.circom -l node_modules --r1cs --wasm -o "$d"
# Single-operator setup for fixtures only. Never use these keys for real financing.
curl --fail --silent --show-error --location --max-time 90 \
  https://circom.info/powersOfTau28_hez_final_14.ptau -o "$d/phase2.ptau"
printf '%s  %s\n' \
  eeefbcf7c3803b523c94112023c7ff89558f9b8e0cf5d6cdcba3ade60f168af4a181c9c21774b94fbae6c90411995f7d854d02ebd93fb66043dbb06f17a831c1 \
  "$d/phase2.ptau" | b2sum --check
$s groth16 setup "$d/invoice.r1cs" "$d/phase2.ptau" "$d/start.zkey"
$s zkey contribute "$d/start.zkey" "$d/invoice.zkey" -e="$(openssl rand -hex 32)"
$s zkey export verificationkey "$d/invoice.zkey" "$d/verification.json"
$s zkey export solidityverifier "$d/invoice.zkey" "$d/Groth16Verifier.sol"
