# ADR 002: the owner's automatic review rule

Status: accepted by the owner on 2026-12-03. This is a deliberate deviation from the v2 specification.

## What changes

The specification says that only a human may approve knowledge (`05_AGENT_EXECUTION_PROMPT.md`, acceptance test A13). The owner could not keep up with the Review Queue and asked for decisions that do not need a click.

Agents still cannot approve anything. Instead, the owner can switch on a rule in **Settings > Automatic review**. ProjectBrain then applies an agent's recommendation after a waiting time. The rule is off by default, and only the human credential can change it.

## Limits

The rule acts only when all of these are true:

- The owner chose both the type of item and the recommendation. Project profiles and `needs_human` can never be chosen.
- An agent proposed the item. It is still `proposed`, untested, and its sources have not changed.
- The recommendation is for the current version of the item and was made after the rule was last saved.
- The recommendation was made at least one hour after the item was proposed.
- The waiting time is over (24 hours by default), and nobody has decided or dismissed it.
- The daily limit is not reached (10 by default).
- For approvals: every source is still up to date, and there is at least one. The owner can turn this one off.

## What "approved" means now

Every decision stores `reviewedBy`: `human` or `policy`.

- `policy` means that a rule approved the item and no human has read it. Search shows this and ranks human approvals first.
- A `policy` approval can never complete Tested & Works. A human must approve the item first.
- The Review Queue lists these items under **Decided by your rule** until a human reviews them.

## Known weakness

All agents share one token. ProjectBrain cannot prove that the agent that recommends an item is not the one that proposed it. The one-hour gap, the waiting time, the daily limit and the source requirement reduce this risk but do not remove it.

## Alternatives not chosen

- **Let the agent token approve directly.** Any agent could then approve its own proposals at once.
- **Apply old recommendations when the rule is switched on.** The owner would approve a backlog without seeing it.
