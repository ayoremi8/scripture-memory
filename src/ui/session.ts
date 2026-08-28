/**
 * The cards, the language, and the day the reviewer is on.
 *
 * Every case in the reducer calls into `src/core` with the current day, so
 * "advance 30 days" needs no special path: it changes one string.
 */

import { useEffect, useReducer } from "react";
import { addDays, day, isDay } from "../core/day.js";
import { RULES } from "../core/rules.js";
import { dueQueue, newCard, review } from "../core/scheduler.js";
import type { CardState, Day, Grade, LanguageCode, Verse } from "../core/types.js";

/**
 * One row per review, appended and never mutated. The card only remembers where
 * it ended up, which cannot answer what the reviewer actually did.
 */
export interface ReviewEvent {
  readonly at: string;
  readonly on: Day;
  readonly verseId: string;
  readonly reference: string;
  readonly language: LanguageCode;
  readonly grade: Grade;
  readonly boxBefore: number;
  readonly boxAfter: number;
  readonly intervalDays: number;
  readonly dueOn: Day;
  /** Absent when the reviewer revealed the verse instead of answering. */
  readonly answer?: {
    readonly mode: "type" | "tap";
    readonly correct: boolean;
    readonly wrongScript: boolean;
    readonly expectedCount: number;
    readonly mismatchCount: number;
    readonly missingCount: number;
    readonly extraCount: number;
  };
}
import { LANGUAGES } from "../core/types.js";
import { readStored, writeStored } from "./storage.js";
import versesJson from "../corpus/generated/verses.json";
import variantsJson from "../corpus/generated/zh-variants.json";

export const VERSES = versesJson as Verse[];
export const ZH_VARIANTS: ReadonlyMap<string, string> = new Map(Object.entries(variantsJson));

const STORAGE_KEY = "scripture-memory/v1";
const cardKey = (verseId: string, language: LanguageCode) => `${verseId}:${language}`;

export interface SessionState {
  readonly cards: Readonly<Record<string, CardState>>;
  /** One at a time. Memorising is done in a language, not in a set of them. */
  readonly language: LanguageCode;
  readonly today: Day;
  /** The real day the session started, so "back to today" is always available. */
  readonly realToday: Day;
  readonly reviews: readonly ReviewEvent[];
}

export type SessionAction =
  | { type: "grade"; card: CardState; grade: Grade; answer?: ReviewEvent["answer"]; at: string }
  | { type: "advance"; days: number }
  | { type: "goToRealToday" }
  | { type: "setLanguage"; language: LanguageCode }
  | { type: "reset" }
  | { type: "restore"; state: SessionState };

/** Every card in the corpus starts at box 0, due immediately. */
function freshCards(on: Day): Record<string, CardState> {
  const cards: Record<string, CardState> = {};
  for (const verse of VERSES) {
    for (const language of LANGUAGES) {
      if (verse.text[language] === undefined) continue;
      cards[cardKey(verse.id, language)] = newCard(
        verse.id,
        verse.reference[language] ?? verse.id,
        language,
        on,
      );
    }
  }
  return cards;
}

export function initialState(realToday: Day): SessionState {
  return { cards: freshCards(realToday), language: "en", today: realToday, realToday, reviews: [] };
}

export function reducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case "grade": {
      const next = review(action.card, action.grade, state.today);
      const event: ReviewEvent = {
        at: action.at,
        on: state.today,
        verseId: action.card.verseId,
        reference: action.card.reference,
        language: action.card.language,
        grade: action.grade,
        boxBefore: action.card.box,
        boxAfter: next.box,
        intervalDays: next.intervalDays,
        dueOn: next.dueOn,
        ...(action.answer === undefined ? {} : { answer: action.answer }),
      };
      return {
        ...state,
        cards: { ...state.cards, [cardKey(next.verseId, next.language)]: next },
        reviews: [...state.reviews, event],
      };
    }
    case "advance":
      // Negative on purpose: checking a schedule needs both directions.
      return { ...state, today: addDays(state.today, action.days) };
    case "goToRealToday":
      return { ...state, today: state.realToday };
    case "setLanguage":
      return { ...state, language: action.language };
    case "reset":
      // Everything, including the language. Reset means reset.
      return initialState(state.realToday);
    case "restore":
      // `realToday` comes from the live mount, so restoring a session left open
      // overnight cannot resurrect yesterday's date.
      return { ...action.state, realToday: state.realToday };
  }
}

/**
 * Saved state is untrusted: an older build may have written it. Overlaying a
 * malformed card onto a good one poisons the deck with no visible cause.
 */
function isCardState(value: unknown): value is CardState {
  if (typeof value !== "object" || value === null) return false;
  const c = value as Record<string, unknown>;
  return (
    typeof c["verseId"] === "string" &&
    typeof c["reference"] === "string" &&
    LANGUAGES.includes(c["language"] as LanguageCode) &&
    typeof c["box"] === "number" &&
    c["box"] >= 0 &&
    c["box"] <= RULES.maxBox &&
    typeof c["intervalDays"] === "number" &&
    typeof c["reps"] === "number" &&
    typeof c["lapses"] === "number" &&
    isDay(c["dueOn"]) &&
    (c["lastReviewedOn"] === null || isDay(c["lastReviewedOn"]))
  );
}

/** Takes the raw string rather than reading storage, so it tests without a DOM. */
export function hydrate(raw: string | null, realToday: Day): SessionState {
  try {
    if (raw === null) return initialState(realToday);
    const saved = JSON.parse(raw) as Partial<SessionState>;

    // Fresh deck first, because the corpus can change between sessions, then
    // overlay only the saved cards that survive validation.
    const cards = freshCards(realToday);
    let discarded = 0;
    for (const [key, card] of Object.entries(saved.cards ?? {})) {
      if (!(key in cards)) continue;
      if (isCardState(card)) cards[key] = card;
      else discarded++;
    }
    if (discarded > 0) {
      console.warn(`Discarded ${discarded} malformed saved cards; they restart at box 0.`);
    }
    const reviews = Array.isArray(saved.reviews) ? saved.reviews : [];

    // Older builds stored a `languages` array.
    const legacy = (saved as { languages?: LanguageCode[] }).languages?.[0];
    const language = LANGUAGES.includes(saved.language as LanguageCode)
      ? (saved.language as LanguageCode)
      : LANGUAGES.includes(legacy as LanguageCode)
        ? (legacy as LanguageCode)
        : "en";
    return {
      cards,
      language,
      // Never behind the real day. Looking forward through the schedule survives
      // a reload; a session saved yesterday reopening on yesterday does not, because
      // the cards that came due overnight would be missing from the queue with
      // nothing but a small -1d badge to say why.
      today: isDay(saved.today) && saved.today > realToday ? saved.today : realToday,
      realToday,
      reviews,
    };
  } catch {
    return initialState(realToday);
  }
}

function load(realToday: Day): SessionState {
  return hydrate(readStored(STORAGE_KEY), realToday);
}

export function useSession(realToday: Day) {
  const [state, dispatch] = useReducer(reducer, realToday, load);

  useEffect(() => {
    writeStored(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  const deck = Object.values(state.cards).filter((c) => c.language === state.language);
  const queue = dueQueue(deck, state.today);
  const dueTotal = deck.filter((c) => c.dueOn <= state.today).length;

  return {
    state,
    dispatch,
    deck,
    queue,
    /** Due but past the daily cap. They roll forward and grow more overdue. */
    backlog: Math.max(0, dueTotal - queue.length),
    cap: RULES.dailyCap,
  };
}

export { day };
