/**
 * Answer checking, from the B_Rules tabs.
 *
 * One named step per row of their table, in their order, rather than one regex.
 * When a case disagrees, the useful question is which step, and that only has an
 * answer if the steps exist separately.
 */

import type { LanguageCode } from "./types.js";

/** Languages compared word by word. Chinese has no whitespace to split on. */
const WORD_LANGUAGES: ReadonlySet<LanguageCode> = new Set<LanguageCode>(["en", "ar", "hi"]);

// --- normalise -------------------------------------------------------------

/** Curly to straight. */
function straightenQuotes(s: string): string {
  return s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
}

/** Full-width forms to ASCII. */
function foldFullWidth(s: string): string {
  return s.replace(/，/g, ",").replace(/；/g, ";");
}

/**
 * Harakat are optional, so they go from both sides. This also disposes of a
 * hazard in the corpus: its Arabic stores shadda before fatha where NFC orders
 * them the other way, so two identical-looking strings compare unequal.
 */
function stripHarakat(s: string): string {
  return s.replace(/[ً-ْـٰ]/g, "");
}

/** Alef wasla equals plain alef; alef maqsura equals yeh. */
function foldArabicLetters(s: string): string {
  return s.replace(/ٱ/g, "ا").replace(/ى/g, "ي");
}

/** The Devanagari nukta may be present or absent. */
function stripNukta(s: string): string {
  return s.replace(/़/g, "");
}

/**
 * `\p{P}` already covers the three the rules name (U+060C, U+0964, U+0965).
 * Listed anyway so a regex engine disagreeing about a category shows up here
 * rather than as three mysteriously failing Hindi cases.
 */
function stripPunctuation(s: string): string {
  return s.replace(/[\p{P}،।॥]/gu, "");
}

function collapseWhitespace(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

/**
 * Simplified and traditional Chinese are deliberately not folded together: the
 * rules make traditional input against a simplified card incorrect, and a
 * conversion here would silently mark it right.
 */
export function normaliseAnswer(input: string, language: LanguageCode): string {
  let s = input.normalize("NFC");
  s = straightenQuotes(s);
  s = foldFullWidth(s);
  if (language === "ar") {
    s = stripHarakat(s);
    s = foldArabicLetters(s);
  }
  if (language === "hi") {
    s = stripNukta(s);
  }
  s = stripPunctuation(s);
  s = s.toLowerCase();
  return collapseWhitespace(s);
}

// --- compare ---------------------------------------------------------------

export type ComparisonMode = "words" | "characters";

export interface AnswerResult {
  readonly correct: boolean;
  /** Every difference is a traditional variant of the card's simplified character. */
  readonly wrongScript: boolean;
  readonly mode: ComparisonMode;
  /** Units in the card, after normalisation. */
  readonly expectedCount: number;
  /** Units in what was typed, after normalisation. */
  readonly actualCount: number;
  /** 1-based positions where a unit is present but wrong. */
  readonly mismatches: readonly number[];
  readonly mismatchCount: number;
  /** 1-based position of the first unit the answer never reached, or null. */
  readonly missingFrom: number | null;
  readonly missingCount: number;
  /** Beyond the spec; see docs/DECISIONS.md. */
  readonly extraCount: number;
}

function split(normalised: string, mode: ComparisonMode): string[] {
  if (normalised === "") return [];
  // Array.from splits by code point, so an astral Han character stays one unit.
  return mode === "words" ? normalised.split(" ") : Array.from(normalised);
}

/** The units a verse is compared in: words for en/ar/hi, characters for zh. */
export function unitsOf(text: string, language: LanguageCode): string[] {
  return split(normaliseAnswer(text, language), comparisonModeFor(language));
}

/**
 * The same units in the form the verse is written in, so Arabic feedback is not
 * rendered with its harakat stripped. Filtered to stay index-aligned with
 * `unitsOf`; `answers.test.ts` pins that alignment across the corpus.
 */
export function displayUnitsOf(text: string, language: LanguageCode): string[] {
  const raw =
    comparisonModeFor(language) === "words"
      ? text.normalize("NFC").trim().split(/\s+/)
      : Array.from(text.normalize("NFC"));
  return raw.filter((unit) => normaliseAnswer(unit, language) !== "");
}

export function comparisonModeFor(language: LanguageCode): ComparisonMode {
  return WORD_LANGUAGES.has(language) ? "words" : "characters";
}

export interface CheckOptions {
  /**
   * Traditional character to its simplified counterpart, built at build time by
   * scripts/build-corpus.ts and passed in so the core keeps no data of its own.
   */
  readonly traditionalVariants?: ReadonlyMap<string, string>;
}

/** Position by position, no fuzzy alignment: a dropped word shifts the rest. */

export function checkAnswer(
  input: string,
  cardText: string,
  language: LanguageCode,
  options: CheckOptions = {},
): AnswerResult {
  const mode = comparisonModeFor(language);
  const expected = split(normaliseAnswer(cardText, language), mode);
  const actual = split(normaliseAnswer(input, language), mode);

  const overlap = Math.min(expected.length, actual.length);
  const mismatches: number[] = [];
  for (let i = 0; i < overlap; i++) {
    if (expected[i] !== actual[i]) mismatches.push(i + 1);
  }

  const missingCount = Math.max(0, expected.length - actual.length);
  const extraCount = Math.max(0, actual.length - expected.length);

  const variants = options.traditionalVariants;
  const wrongScript =
    language === "zh" &&
    mismatches.length > 0 &&
    missingCount === 0 &&
    extraCount === 0 &&
    variants !== undefined &&
    mismatches.every((pos) => variants.get(actual[pos - 1] ?? "") === expected[pos - 1]);

  return {
    correct: mismatches.length === 0 && missingCount === 0 && extraCount === 0,
    wrongScript,
    mode,
    expectedCount: expected.length,
    actualCount: actual.length,
    mismatches,
    mismatchCount: mismatches.length,
    missingFrom: missingCount > 0 ? actual.length + 1 : null,
    missingCount,
    extraCount,
  };
}
