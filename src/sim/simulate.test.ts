import { describe, expect, it } from "vitest";
import { addDays, day } from "../core/day.js";
import { RULES } from "../core/rules.js";
import { dueQueue, isDue, newCard, review } from "../core/scheduler.js";
import type { CardState } from "../core/types.js";
import { DILIGENT, LAPSED, LEARNERS, STRUGGLING, seededRandom, type Learner } from "./learner.js";
import { simulate, syntheticCorpus } from "./simulate.js";

const START = day("2026-01-01");
const VERSES = syntheticCorpus(8, ["en", "zh", "ar", "hi"]);

function run(learner = DILIGENT, days = 30, seed = 1) {
  return simulate({ verses: VERSES, language: "en", learner, startOn: START, days, seed });
}

describe("30-day simulation", () => {
  it("is reproducible: the same seed gives byte-identical results", () => {
    expect(JSON.stringify(run(DILIGENT, 30, 7))).toEqual(JSON.stringify(run(DILIGENT, 30, 7)));
  });

  it("runs a month for every learner profile in well under a second", () => {
    const started = performance.now();
    for (const learner of LEARNERS) run(learner, 30, 3);
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it("never schedules a card into the past", () => {
    for (const report of run().days) {
      expect(report.backlog).toBeGreaterThanOrEqual(0);
    }
    for (const card of run().finalCards) {
      expect(card.lastReviewedOn === null || card.dueOn >= card.lastReviewedOn).toBe(true);
    }
  });

  it("never surfaces more than the daily cap of 20", () => {
    const big = simulate({
      verses: syntheticCorpus(60, ["en"]),
      language: "en",
      learner: DILIGENT,
      startOn: START,
      days: 30,
      seed: 9,
    });
    for (const report of big.days) {
      expect(report.reviewsDone).toBeLessThanOrEqual(20);
    }
    // 60 cards all due on day one against a cap of 20 must produce a backlog.
    expect(big.totals.peakBacklog).toBeGreaterThan(0);
  });

  it("keeps the daily load bounded rather than growing without limit", () => {
    const load = run(DILIGENT, 60, 2).days.map((d) => d.reviewsDone);
    const firstWeek = load.slice(0, 7).reduce((a, b) => a + b, 0);
    const lastWeek = load.slice(-7).reduce((a, b) => a + b, 0);
    expect(lastWeek).toBeLessThan(firstWeek * 4);
  });

  it("actually establishes cards for a diligent learner", () => {
    expect(run(DILIGENT, 30, 1).totals.established).toBeGreaterThan(0);
  });

  it("gives a struggling learner more lapses than a diligent one", () => {
    expect(run(STRUGGLING, 30, 5).totals.lapses).toBeGreaterThan(run(DILIGENT, 30, 5).totals.lapses);
  });

  it("surfaces the pile a learner comes back to after a week away", () => {
    const result = run(LAPSED, 30, 4);
    expect(result.days[14]?.studied).toBe(true);

    // Derived, not a constant: this asserted the whole deck until a card reached
    // box 4 and was legitimately not due a week later. A constant encodes the bug.
    const asTheWeekAwayFoundThem = run(LAPSED, 7, 4).finalCards;
    for (const d of result.days.filter((r) => !r.studied)) {
      const due = asTheWeekAwayFoundThem.filter((c) => isDue(c, d.on)).length;
      expect(d.skipped).toBe(due);
      // Nothing was held back by the cap, because nobody sat down to hit it.
      expect(d.backlog).toBe(0);
    }
    expect(result.totals.peakSkipped).toBeGreaterThan(0);
  });

  // The app recomputes the queue after every grade, so an again'd card comes back
  // the same day. A snapshot-per-day loop cannot, and the two drifted apart.
  describe("agrees with the app about again", () => {
    const ALWAYS_AGAIN: Learner = {
      name: "Always again",
      grade: () => "again",
      studiesOn: () => true,
    };

    it("re-surfaces a card graded again within the same day", () => {
      const result = simulate({
        verses: syntheticCorpus(1, ["en"]),
        language: "en",
        learner: ALWAYS_AGAIN,
        startOn: START,
        days: 1,
        seed: 1,
      });
      expect(result.days[0]?.reviewsDone).toBeGreaterThan(1);
      expect(result.finalCards[0]?.reps).toBeGreaterThan(1);
    });

    it("spends the daily cap on reviews, not on distinct cards", () => {
      const result = simulate({
        verses: syntheticCorpus(60, ["en"]),
        language: "en",
        learner: ALWAYS_AGAIN,
        startOn: START,
        days: 1,
        seed: 1,
      });
      expect(result.days[0]?.reviewsDone).toBe(20);
    });

    it("produces exactly what the app's recompute-after-every-grade loop produces", () => {
      // Replaying the app's loop and requiring identical cards is the only
      // assertion that actually pins the two together.
      const verses = syntheticCorpus(5, ["en"]);
      const learner = STRUGGLING;

      const sim = simulate({ verses, language: "en", learner, startOn: START, days: 3, seed: 11 });

      const random = seededRandom(11);
      const deck = new Map(
        verses.map((v) => {
          const c = newCard(v.id, v.reference["en"]!, "en", START);
          return [`${c.verseId}:${c.language}`, c] as const;
        }),
      );
      for (let i = 0; i < 3; i++) {
        const on = addDays(START, i);
        if (!learner.studiesOn(i, random)) continue;
        let budget = RULES.dailyCap;
        while (budget > 0) {
          const card = dueQueue([...deck.values()], on)[0];
          if (card === undefined) break;
          const grade = learner.grade(card, random);
          deck.set(`${card.verseId}:${card.language}`, review(card, grade, on));
          budget--;
        }
      }

      const shape = (cards: readonly CardState[]) =>
        JSON.stringify([...cards].sort((a, b) => a.verseId.localeCompare(b.verseId)));
      expect(shape(sim.finalCards)).toEqual(shape([...deck.values()]));
    });
  });

  it("never reports a cap backlog for a deck smaller than the cap", () => {
    // The assertion the merged `backlog` field could not make, which is what let
    // "peak backlog 8" out of a deck of 8 reach the printed output.
    for (const learner of LEARNERS) {
      const result = run(learner, 30, 4);
      expect(result.totals.peakBacklog).toBe(0);
      for (const d of result.days) {
        expect(d.studied ? d.skipped : d.backlog).toBe(0);
      }
    }
  });
});
