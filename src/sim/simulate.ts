/**
 * A month of study in milliseconds. Possible only because the day is an argument
 * rather than something `src/core` reads off the clock.
 */

import { addDays, day } from "../core/day.js";
import { RULES, type RuleTable } from "../core/rules.js";
import { dueQueue, isDue, newCard, review } from "../core/scheduler.js";
import type { CardState, Day, LanguageCode, Verse } from "../core/types.js";
import type { Learner } from "./learner.js";
import { seededRandom } from "./learner.js";

export interface SimulationOptions {
  readonly verses: readonly Verse[];
  readonly language: LanguageCode;
  readonly learner: Learner;
  readonly startOn: Day;
  readonly days: number;
  readonly seed: number;
  readonly rules?: RuleTable;
}

export interface DayReport {
  readonly dayIndex: number;
  readonly on: Day;
  readonly studied: boolean;
  /** Reviews performed. Exceeds the number of distinct cards when `again` is used. */
  readonly reviewsDone: number;
  /** Reviews that were a second or later look at a card already seen today. */
  readonly repeats: number;
  /**
   * Due and did not fit under the daily cap. Non-zero only on a day of study,
   * because the cap is what produced it; a skipped day counts under `skipped`.
   * Merged, the field contradicts itself once the deck is smaller than the cap.
   */
  readonly backlog: number;
  /** Cards that were due on a day the learner did not study at all. */
  readonly skipped: number;
  readonly recalled: number;
  readonly lapsed: number;
  /** Box 5: a 60-day interval, which is as memorised as this system records. */
  readonly atMaxBox: number;
  /** Box 3 or higher, meaning a week or more between reviews. */
  readonly established: number;
}

export interface SimulationResult {
  readonly options: Omit<SimulationOptions, "verses" | "learner"> & { learnerName: string; verseCount: number };
  readonly days: readonly DayReport[];
  readonly finalCards: readonly CardState[];
  readonly totals: {
    readonly reviews: number;
    readonly lapses: number;
    readonly cards: number;
    readonly established: number;
    readonly atMaxBox: number;
    /** The worst overflow the daily cap ever produced on a day of study. */
    readonly peakBacklog: number;
    /** The largest pile ever waiting on a day the learner did not sit down. */
    readonly peakSkipped: number;
    /** Same-day second looks, the thing a snapshot-per-day loop could not produce. */
    readonly repeats: number;
    readonly daysWithNothingDue: number;
  };
}

export function simulate(options: SimulationOptions): SimulationResult {
  const rules = options.rules ?? RULES;
  const random = seededRandom(options.seed);
  const key = (c: { verseId: string; language: LanguageCode }) => `${c.verseId}:${c.language}`;

  // No new-card allowance in the rules, only the daily cap, so the whole corpus is
  // live on day one and the cap is what meters it out.
  const cards = new Map<string, CardState>(
    options.verses
      .filter((verse) => verse.text[options.language] !== undefined)
      .map((verse) => {
        const card = newCard(
          verse.id,
          verse.reference[options.language] ?? verse.id,
          options.language,
          options.startOn,
          rules,
        );
        return [key(card), card] as const;
      }),
  );

  const reports: DayReport[] = [];

  for (let dayIndex = 0; dayIndex < options.days; dayIndex++) {
    const on = addDays(options.startOn, dayIndex);
    const allDue = [...cards.values()].filter((c) => isDue(c, on));

    if (!options.learner.studiesOn(dayIndex, random)) {
      reports.push({
        dayIndex,
        on,
        studied: false,
        reviewsDone: 0,
        repeats: 0,
        backlog: 0,
        skipped: allDue.length,
        recalled: 0,
        lapsed: 0,
        atMaxBox: [...cards.values()].filter((c) => c.box === rules.maxBox).length,
        established: [...cards.values()].filter((c) => c.box >= 3).length,
      });
      continue;
    }

    /*
     * Head of the queue, grade, recompute. Not: snapshot the queue and iterate.
     *
     * `again` schedules for the same day, so the card is due the moment it is
     * graded and the app surfaces it again. A snapshot cannot, having already
     * consumed it. `simulate.test.ts` replays this loop by hand and requires
     * identical cards, so the two cannot drift.
     *
     * The cap is spent on reviews rather than distinct cards, which is what
     * bounds the loop and settles the open question in docs/DECISIONS.md.
     */
    let budget = rules.dailyCap;
    let recalled = 0;
    let lapsed = 0;
    const seen = new Set<string>();
    while (budget > 0) {
      const card = dueQueue([...cards.values()], on, rules)[0];
      if (card === undefined) break;
      const grade = options.learner.grade(card, random);
      if (grade === "again") lapsed++;
      else recalled++;
      cards.set(key(card), review(card, grade, on, rules));
      seen.add(key(card));
      budget--;
    }

    // Still due at day's end and never reached. A card graded `again` was reached,
    // so it is excluded even though it is due again.
    const heldBack = [...cards.values()].filter((c) => isDue(c, on) && !seen.has(key(c))).length;

    reports.push({
      dayIndex,
      on,
      studied: true,
      reviewsDone: recalled + lapsed,
      repeats: recalled + lapsed - seen.size,
      backlog: heldBack,
      skipped: 0,
      recalled,
      lapsed,
      atMaxBox: [...cards.values()].filter((c) => c.box === rules.maxBox).length,
      established: [...cards.values()].filter((c) => c.box >= 3).length,
    });
  }

  const finalCards = [...cards.values()];

  return {
    options: {
      language: options.language,
      startOn: options.startOn,
      days: options.days,
      seed: options.seed,
      learnerName: options.learner.name,
      verseCount: options.verses.length,
    },
    days: reports,
    finalCards,
    totals: {
      reviews: reports.reduce((n, d) => n + d.reviewsDone, 0),
      lapses: reports.reduce((n, d) => n + d.lapsed, 0),
      cards: finalCards.length,
      established: finalCards.filter((c) => c.box >= 3).length,
      atMaxBox: finalCards.filter((c) => c.box === rules.maxBox).length,
      peakBacklog: reports.reduce((n, d) => Math.max(n, d.backlog), 0),
      peakSkipped: reports.reduce((n, d) => Math.max(n, d.skipped), 0),
      repeats: reports.reduce((n, d) => n + d.repeats, 0),
      daysWithNothingDue: reports.filter((d) => d.studied && d.reviewsDone === 0).length,
    },
  };
}

/** N placeholder verses, for tests and the CLI. */
export function syntheticCorpus(count: number, languages: readonly LanguageCode[]): Verse[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `verse-${String(i + 1).padStart(3, "0")}`,
    reference: Object.fromEntries(languages.map((l) => [l, `Ref ${String(i + 1).padStart(3, "0")}`])),
    text: Object.fromEntries(languages.map((l) => [l, `Text ${i + 1}`])),
  }));
}

export { day };
