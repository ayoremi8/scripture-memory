# 0002. The organisers' rules live in exactly one file

**Status:** Accepted
**Date:** 2026-08-26

## Context

We are building against rules we have not read yet. They arrive with the dataset. We have four days, so we cannot wait for them before starting, and we cannot afford for their arrival to invalidate the work done before.

## Decision

`src/core/rules.ts` holds a `RuleTable`: every constant and every per-grade behaviour the organisers specify, as data. `scheduler.ts` reads that table and contains no scheduling constants of its own. `PLACEHOLDER_RULES` exists only so the harness runs end to end today, and is expected to be replaced wholesale.

The same shape applies to their file format. `src/conformance/adapter.ts` is the only file that knows how their correctness table is laid out.

## Consequences

When the real rules land, one file changes and the tests, the simulation, the conformance runner, and the UI all keep working. When their file format turns out to be CSV with different column names, one other file changes.

The risk this does not cover: rules that cannot be expressed as a table at all, for instance a rule that depends on the learner's whole history rather than the card's state. If that happens, `RuleTable` is the wrong shape, and we would rather discover that on day two by trying to write the rules into it than on day four by discovering the scheduler cannot express a case.

Which is the actual point. The placeholder is not a guess at the answer. It is a probe for whether the shape is right.

## Outcome, 2026-08-26

The rules arrived. The prediction was half right, and the half it got wrong is the more interesting one.

**What held.** The simulation, the conformance runner, the day arithmetic and the whole pure-core boundary needed no design change at all. Every one of those depends on the *shape* of the architecture (a day passed in as an argument, no ambient clock) rather than on what the rules say, so replacing the rules did not touch them.

**What did not hold.** The claim that "one file changes" was too strong. The placeholder assumed an SM-2 style ease multiplier, and the real rules have no ease at all: fixed intervals `[0, 1, 3, 7, 21, 60]` read from a table by box number. That is a different **shape**, not different constants. So `RuleTable` was rewritten, `CardState` lost `ease` and gained `reference` (the queue ordering rule sorts on it), `scheduler.ts` was rewritten, and every scheduler test with it.

**Why the probe still paid.** Discovering that the shape was wrong took about twenty minutes, because there was exactly one place to look and a test suite that failed loudly and specifically. Had the ease assumption been spread across the scheduler, the UI, and the simulation, the same discovery would have been a day.

The lesson to carry into the answer checker: isolating a guess is worth doing even when the guess turns out to be wrong. Especially then.
