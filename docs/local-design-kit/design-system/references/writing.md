# Writing inside the UI

1. **Say what it is, in the user's words.** "When a payment is made", not "when a settlement event fires". Keep codenames and
   mechanisms on developer pages.
2. **One term per concept.** Pick payer/payee/recipient (or customer/account/member) and never swap them. If two different
   people could be confused, name them by role and show a "who is who" box.
3. **Say who acts.** Every step of a process names the actor and whether it is automatic. Never imply automation when a person
   must click; never hide that a step is automatic when it is the point.
4. **Buttons are verbs with objects:** "Create payout", "Review and lock", not "Submit" or "OK".
5. **Errors:** what happened, what it affects, what to do. No codes alone, no blame. Keep the code in a details line.
6. **Empty states** say what will appear here and how to make it happen.
7. **Numbers carry units, and definitions when they could be misread.** "1 to 2 s, origin block to callback block".
8. **Helper text** goes below the field and says what is allowed, the limit, and what happens if left empty.
9. **Be brief.** If one sentence answers it, write one sentence.
10. **Do not use** hype or unproven words: instant, unstoppable, seamless, secure, audited, production-ready, guaranteed.
11. **Limits live next to claims,** not on a separate page nobody reads.
12. **Test the copy with a stranger.** If they hesitate on a label, rewrite it.

## A before and after

Before: "When a bill is settled / When a job ends."
After: "When a payment is made (a named payer pays a named payee at least a set amount)" and "When a job ends a certain way
(completed, recovered or rolled back, each explained)", plus a "How it works" panel of four steps, each with an actor badge.
