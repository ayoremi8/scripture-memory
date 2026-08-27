# Scripture Memory

A spaced-repetition trainer for memorising Scripture in English, Mandarin, Arabic, and Hindi.

Competition entry, Option B.

## Quick start

```bash
npm install && npm run check
```

That runs the types, the test suite, and the correctness table in one pass.

```bash
npm run sim -- 30 1
```

Four learner profiles through a month of study, in about fourteen milliseconds. This is the answer to *"show us the schedule works without us waiting a month to find out."*

```bash
npm run dev
```

## How it is put together

```
src/core/          Pure domain. No React, no DOM, no clock. 
  rules.ts         The organisers' scheduling rules, as data. The only file that
                   changes when the real rules arrive.
  scheduler.ts     (state, grade, day) -> state
  day.ts           UTC calendar arithmetic, validated strictly

src/conformance/   The correctness table, run and reported
  adapter.ts       The only file that knows the organisers' file format
  runner.ts        npm run conformance

src/sim/           Seeded, reproducible multi-day simulation
src/ui/            React. May import core. Core may never import this.

data/              Their files, and our gap list
docs/CONFORMANCE.md  Generated. Which cases pass, which fail, which are declared gaps.
docs/DECISIONS.md    Choices a judge might ask about.
docs/adr/            The two decisions worth an essay.
```

### The dependency rule, drawn

```mermaid
flowchart TB
  clock(["new Date()"])
  main["src/main.tsx"]
  ui["src/ui<br>React, the only thing with a DOM"]
  conf["src/conformance<br>runs the organisers' tables"]
  sim["src/sim<br>seeded, any number of days"]

  clock -->|"the only clock read in the app"| main
  main -->|"the day, passed in as a value"| ui

  ui --> corebox
  conf --> corebox
  sim --> corebox

  subgraph corebox ["src/core: imports no React, no DOM, no clock"]
    direction LR
    sched["scheduler.ts<br>(state, grade, day) to state"]
    ans["answers.ts<br>normalise, then compare"]
    rules["rules.ts<br>the rule table, as data"]
    day["day.ts<br>UTC calendar arithmetic"]
    sched --> rules
    sched --> day
  end
```

Every arrow points down. `src/core` sits at the bottom and imports nothing above it, so the three callers are interchangeable from its point of view: the simulation is not a test harness bolted onto the app, it is a third caller of the same functions the reviewer drives. That is why a month of scheduling and a live review session cannot disagree, and why neither the simulation nor the conformance runner needs to mock or control a clock.

The load-bearing rule is that `src/core` never reads the ambient clock. Every function takes the current day as an argument, which is why a month of scheduling can be proved in milliseconds and why the conformance runner can construct any card state the organisers describe without mocking anything. [ADR 0001](./docs/adr/0001-pure-core-no-ambient-clock.md) has the reasoning.

## Knowing what we fail

The brief says you do not need to pass every case, but you do need to know which ones you fail. So:

```bash
npm run conformance
```

Every failing case must be **declared** in `data/gaps.json` with a written reason. An undeclared failure exits non-zero and fails the build; a declared one does not. A gap entry for a case that now passes also fails the build, because a stale gap list makes the honest entries unbelievable.

The result is written to [docs/CONFORMANCE.md](./docs/CONFORMANCE.md) every run.

## Working on this

Five things that are easy to break by accident.

- **A failing conformance case is fine. An undeclared one is not.** Fix the code or write down why you are not going to. Never make a case pass by editing the case.
- **Never hand-edit anything in `data/` that came from the organisers.** Corrections go through a documented transform, because a hand-edit is a change nobody can find later.
- **Randomness is seeded and passed in.** A simulation you cannot reproduce is an anecdote.
- **Design tokens live in `src/styles/theme.css`.** A raw hex value or an arbitrary pixel size in a component means the scale is missing a step. Add the step.
- **Set `lang` on any element holding verse text.** The per-script font, size, leading and direction all key off it, and so does the browser's own shaping and line breaking.

`npm run subset` re-cuts the fonts to exactly the glyphs in the corpus, so re-run it after touching `data/`. It needs `fonttools` and the source faces in `vendor/fonts`; without them the app falls back to Google Fonts, which is what it currently does. See [docs/GAPS.md](./docs/GAPS.md).
