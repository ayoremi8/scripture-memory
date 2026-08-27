/**
 * B_Check_Answers.
 *
 * The rules define the mechanics of checking and never define the three verdict
 * words, so these are ours:
 *
 *   correct    nothing wrong, missing, or extra
 *   incorrect  nothing matched, or the right verse in the wrong script
 *   partial    everything else, including the verse recited in full and run on
 *
 * Wrong-script has to be categorical, not a threshold: their table calls a
 * 30%-missing answer Partial and a 23%-wrong traditional answer Incorrect.
 */

import { checkAnswer, type AnswerResult } from "../core/answers.js";
import type { LanguageCode, Verse } from "../core/types.js";
import { classify, compare, type CaseResult } from "./types.js";

export type Verdict = "correct" | "partial" | "incorrect";

export interface AnswerCase {
  readonly id: string;
  readonly reference: string;
  readonly language: LanguageCode;
  readonly changed: string;
  readonly input: string;
  readonly expect: Record<string, unknown> & { readonly verdict: Verdict };
  readonly stated: string;
}

export function verdictFor(r: AnswerResult): Verdict {
  if (r.correct) return "correct";
  if (r.wrongScript) return "incorrect";
  const matched = r.expectedCount - r.mismatchCount - r.missingCount;
  return matched <= 0 ? "incorrect" : "partial";
}

export function runAnswerCase(
  c: AnswerCase,
  verses: readonly Verse[],
  variants: ReadonlyMap<string, string>,
  gaps: ReadonlyMap<string, string>,
): CaseResult {
  const verse = verses.find((v) => v.reference[c.language] === c.reference);
  if (verse === undefined) throw new Error(`${c.id}: no verse for ${c.reference}`);
  const cardText = verse.text[c.language];
  if (cardText === undefined) throw new Error(`${c.id}: ${c.reference} has no ${c.language} text`);

  const result = checkAnswer(c.input, cardText, c.language, { traditionalVariants: variants });
  const actual: Record<string, unknown> = { ...result, verdict: verdictFor(result) };
  const deltas = compare(c.expect, actual);
  return classify(c.id, "answers", `${c.reference} ${c.language}: ${c.changed}`, deltas, gaps);
}
