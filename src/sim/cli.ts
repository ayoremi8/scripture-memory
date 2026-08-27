/** `npm run sim -- [days] [seed]`. Every learner profile, with a load sparkline. */

import { styleText } from "node:util";
import { day } from "../core/day.js";
import { LEARNERS } from "./learner.js";
import { simulate, syntheticCorpus } from "./simulate.js";

const days = Number(process.argv[2] ?? 30);
const seed = Number(process.argv[3] ?? 1);
const START = day("2026-01-01");
const BARS = " ▁▂▃▄▅▆▇█";

const dim = (s: string) => styleText("dim", s);
const bold = (s: string) => styleText("bold", s);

function sparkline(values: readonly number[]): string {
  const max = Math.max(1, ...values);
  return values.map((v) => BARS[Math.min(BARS.length - 1, Math.round((v / max) * (BARS.length - 1)))]).join("");
}

const verses = syntheticCorpus(Number(process.argv[4] ?? 8), ["en", "zh", "ar", "hi"]);

console.log();
console.log(bold(`${days}-day simulation`) + dim(`  |  ${verses.length} verses  |  seed ${seed}`));
console.log();

const started = process.hrtime.bigint();

for (const learner of LEARNERS) {
  const result = simulate({ verses, language: "en", learner, startOn: START, days, seed });
  const load = result.days.map((d) => d.reviewsDone);

  console.log(`  ${bold(learner.name)}`);
  console.log(`  ${sparkline(load)} ${dim(`peak ${Math.max(...load)}/day`)}`);
  // `backlog` is what the cap held back on a day of study; `waiting` is what a
  // skipped day left standing. One number for both contradicts itself as soon as
  // the deck is smaller than the cap, which it is here.
  const t = result.totals;
  console.log(
    dim(
      `  ${t.cards} cards  |  ${t.reviews} reviews  |  ${t.lapses} lapses  |  ` +
        `${t.established} at box 3+  |  ${t.atMaxBox} at box 5  |  ` +
        `peak backlog ${t.peakBacklog}` +
        (t.repeats > 0 ? `  |  ${t.repeats} same-day repeats after again` : "") +
        (t.peakSkipped > 0 ? `  |  peak waiting after a skipped day ${t.peakSkipped}` : ""),
    ),
  );
  console.log();
}

const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6;
console.log(dim(`${LEARNERS.length} learners x ${days} days simulated in ${elapsedMs.toFixed(1)}ms`));
console.log();
