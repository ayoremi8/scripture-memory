/**
 * Domain types. Nothing in `src/core` imports React, the DOM, or the filesystem,
 * and nothing reads the ambient clock. See docs/adr/0001.
 */

/** Calendar day in UTC, `YYYY-MM-DD`. The scheduler thinks in days, not instants. */
export type Day = string & { readonly __brand: "Day" };

export type LanguageCode = "en" | "zh" | "ar" | "hi";

export const LANGUAGES: readonly LanguageCode[] = ["en", "zh", "ar", "hi"];

export interface LanguageMeta {
  readonly code: LanguageCode;
  readonly englishName: string;
  /** Name in its own script, for the language picker. */
  readonly endonym: string;
  readonly direction: "ltr" | "rtl";
  /** BCP 47 tag, set on `lang=` so the browser shapes and hyphenates correctly. */
  readonly bcp47: string;
}

export const LANGUAGE_META: Readonly<Record<LanguageCode, LanguageMeta>> = {
  en: { code: "en", englishName: "English", endonym: "English", direction: "ltr", bcp47: "en" },
  zh: { code: "zh", englishName: "Mandarin", endonym: "中文", direction: "ltr", bcp47: "zh-Hans" },
  ar: { code: "ar", englishName: "Arabic", endonym: "العربية", direction: "rtl", bcp47: "ar" },
  hi: { code: "hi", englishName: "Hindi", endonym: "हिन्दी", direction: "ltr", bcp47: "hi" },
};

export interface Verse {
  /** Stable slug. Never derived from display text. */
  readonly id: string;
  readonly reference: Readonly<Partial<Record<LanguageCode, string>>>;
  readonly text: Readonly<Partial<Record<LanguageCode, string>>>;
}

/** One verse in one language is one card. A verse memorised in Arabic is not the same card as in English. */
export interface CardId {
  readonly verseId: string;
  readonly language: LanguageCode;
}

export type Grade = "again" | "hard" | "good" | "easy";

export const GRADES: readonly Grade[] = ["again", "hard", "good", "easy"];

/** Everything the scheduler needs. Add a field only if a rule reads it. */
export interface CardState {
  readonly verseId: string;
  /** Denormalised from the corpus because `dueQueue` sorts on it. */
  readonly reference: string;
  readonly language: LanguageCode;
  /** Leitner box, 0 to 5. The interval is read from the rule table by box. */
  readonly box: number;
  /** Days from the last review to `dueOn`. */
  readonly intervalDays: number;
  readonly reps: number;
  readonly lapses: number;
  readonly dueOn: Day;
  readonly lastReviewedOn: Day | null;
}

export interface Review {
  readonly verseId: string;
  readonly language: LanguageCode;
  readonly grade: Grade;
  readonly on: Day;
}
