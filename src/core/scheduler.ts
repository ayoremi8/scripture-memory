/**
 * The scheduler. Pure functions over (state, grade, day) -> state.
 *
 * Every function takes the current day as an argument. That is what lets the
 * reviewer move the date from the interface and lets a month simulate in
 * milliseconds, on the same code path.
 */

import { addDays, daysBetween, isOnOrBefore } from "./day.js";
import { RULES, intervalForBox, type RuleTable } from "./rules.js";
import type { CardState, Day, Grade, LanguageCode, Verse } from "./types.js";

/** New card: box 0, due immediately. */
export function newCard(
  verseId: string,
  reference: string,
  language: LanguageCode,
  on: Day,
  rules: RuleTable = RULES,
): CardState {
  return {
    verseId,
    reference,
    language,
    box: 0,
    intervalDays: intervalForBox(0, rules),
    reps: 0,
    lapses: 0,
    dueOn: on,
    lastReviewedOn: null,
  };
}

/**
 * The next due date counts from the review date, not the due date, so a card
 * answered four days late does not compound into an unclearable backlog.
 */
export function review(card: CardState, grade: Grade, on: Day, rules: RuleTable = RULES): CardState {
  const delta = rules.boxDelta[grade];

  const box =
    delta === "reset" ? 0 : Math.min(rules.maxBox, Math.max(0, card.box + delta));

  // `hard` is the only grade whose interval is not read straight from the table.
  const intervalDays =
    grade === "hard"
      ? Math.max(rules.hardMinimumDays, Math.floor(intervalForBox(card.box, rules) * rules.hardFactor))
      : intervalForBox(box, rules);

  return {
    verseId: card.verseId,
    reference: card.reference,
    language: card.language,
    box,
    intervalDays,
    reps: card.reps + 1,
    lapses: grade === "again" ? card.lapses + 1 : card.lapses,
    dueOn: addDays(on, intervalDays),
    lastReviewedOn: on,
  };
}

export function isDue(card: CardState, on: Day): boolean {
  return isOnOrBefore(card.dueOn, on);
}

/** How many days late this card is. Negative means not yet due. */
export function daysOverdue(card: CardState, on: Day): number {
  return daysBetween(card.dueOn, on);
}

/**
 * Most overdue first, then lowest box, then reference A to Z, capped.
 *
 * The rules stop at reference, which ties four cards per verse. Language breaks
 * it, so the order is total. Beyond the spec; see docs/DECISIONS.md.
 */
export function dueQueue(cards: readonly CardState[], on: Day, rules: RuleTable = RULES): CardState[] {
  return cards
    .filter((card) => isDue(card, on))
    .sort(
      (a, b) =>
        daysOverdue(b, on) - daysOverdue(a, on) ||
        a.box - b.box ||
        a.reference.localeCompare(b.reference, "en") ||
        a.language.localeCompare(b.language, "en"),
    )
    .slice(0, rules.dailyCap);
}

/** Cards in the corpus not yet started, in reference order. */
export function unstartedCards(
  verses: readonly Verse[],
  language: LanguageCode,
  started: ReadonlySet<string>,
  on: Day,
  rules: RuleTable = RULES,
): CardState[] {
  return verses
    .filter((verse) => verse.text[language] !== undefined)
    .filter((verse) => !started.has(`${verse.id}:${language}`))
    .map((verse) => newCard(verse.id, verse.reference[language] ?? verse.id, language, on, rules));
}
