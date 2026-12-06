# Writing rules (from the first real run of the app)

A first-time user said every field looked auto-filled, every step had to be done by hand, and "bill settled" and "job
ends" were unclear. These rules came out of that.

1. **Say who acts, on every step.** Badge each step: *You sign*, *The payer signs*, *Automatic: nobody signs*, *One click,
   from any account*. The automatic step is the only one in green (`.tl-by.auto`). Never imply a step is automatic when a
   person must click.
2. **Say which roles the wallet fills.** Anything left empty that falls back to the connected wallet is shown in a
   *Who is who* box, with the number of signatures it will take. Nothing is filled in silently.
3. **Plain words for the trigger.** "When a payment is made" (payer, payee, amount) and "When a job ends a certain way"
   (completed, recovered, rolled back, each explained). Not "bill", "settle" or "saga" in front of a visitor. Keep
   contract terms on developer pages.
4. **Two people, two words.** The *payee* gets the trigger payment. The *recipient* gets the payout. Never use one word
   for both.
5. **One idea per beat.** A short sentence of what happens, then who does it.
6. **Numbers carry their definition.** Latency is "origin block to callback block", at 1 second resolution. It leaves out
   the time to mine the origin transaction.
7. **Do not say** unstoppable, instant, real-time, production-ready, audited or guaranteed.
8. **State the limits where the claim is made:** testnet only, our own demo origins, one operator, the release is a
   separate transaction.
