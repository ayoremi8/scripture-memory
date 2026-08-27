# 0001. The core is pure and never reads the clock

**Status:** Accepted
**Date:** 2026-08-26

## Context

The brief asks for two things that look unrelated:

> We'll give you the verses and the rules for when a card comes up for review again.
> Someone should be able to use it every day for a month and you should be able to show us the schedule works without us waiting a month to find out.

and

> Each option has a dataset and a correctness table. You do not need to pass every case. You do need to know which ones you fail.

They are the same requirement wearing two hats. Both need to put the scheduler into an arbitrary state at an arbitrary date and inspect what it does, thousands of times, in the time it takes to press enter.

The default way to build this makes that impossible. A scheduler that calls `Date.now()` inside itself can only ever be tested at the current instant. Testing it then requires either mocking global time, which is fragile and leaks between tests, or waiting, which is the thing the brief explicitly rules out.

## Decision

`src/core` imports nothing from React, the DOM, or the filesystem, and never reads the ambient clock. Every function that depends on the current day takes it as a `Day` argument. The UI reads the real clock once, at the edge, and passes the day inward.

The domain thinks in **calendar days in UTC**, not instants. Time zones are a presentation concern. A card due "tomorrow" is due on a date, not at an hour, and modelling it as an instant would introduce a class of off-by-one bug that only appears for users near midnight or on the other side of the world, which is precisely the audience for a four-language Scripture tool.

## Consequences

Good:

- A month of study for four learner profiles simulates in about fourteen milliseconds.
- Conformance cases construct their own history by replaying reviews on given dates. No mocking anywhere in the test suite.
- The scheduler can be reasoned about on paper, because it is a pure function.

Costs:

- The current day has to be threaded through the UI rather than read wherever it is wanted. This is a small, permanent tax.
- "What day is it for this user" becomes an explicit decision at the edge rather than an accident. That is a cost in code and a benefit in correctness.

## Alternatives rejected

**Mock the global clock in tests.** Works for unit tests, does nothing for the simulation, and leaves the production code untestable by inspection.

**Store instants and compare with a timezone-aware library.** More faithful to wall-clock reality, more machinery, and it buys nothing: the rules are expressed in days.
