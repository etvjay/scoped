pragma circom 2.1.0;

include "circomlib/circuits/eddsaposeidon.circom";
include "circomlib/circuits/comparators.circom";

template Invoice() {
    signal input issuerX;
    signal input issuerY;
    signal input business;
    signal input asset;
    signal input advance;
    signal input quoteHi;
    signal input quoteLo;
    signal input invoiceId;
    signal input face;
    signal input rX;
    signal input rY;
    signal input s;
    signal output tag;
    signal output dealBinding;

    component a = Num2Bits(64);
    component f = Num2Bits(64);
    a.in <== advance;
    f.in <== face;
    component cap = LessEqThan(67);
    cap.in[0] <== 5 * advance;
    cap.in[1] <== 4 * face;
    cap.out === 1;

    component message = Poseidon(4);
    message.inputs[0] <== invoiceId;
    message.inputs[1] <== business;
    message.inputs[2] <== asset;
    message.inputs[3] <== face;
    component sig = EdDSAPoseidonVerifier();
    sig.enabled <== 1;
    sig.Ax <== issuerX;
    sig.Ay <== issuerY;
    sig.R8x <== rX;
    sig.R8y <== rY;
    sig.S <== s;
    sig.M <== message.out;

    component stable = Poseidon(3);
    stable.inputs[0] <== issuerX;
    stable.inputs[1] <== issuerY;
    stable.inputs[2] <== invoiceId;
    tag <== stable.out;
    component binding = Poseidon(3);
    binding.inputs[0] <== tag;
    binding.inputs[1] <== quoteHi;
    binding.inputs[2] <== quoteLo;
    dealBinding <== binding.out;
}

component main {public [issuerX, issuerY, business, asset, advance, quoteHi, quoteLo]} = Invoice();
