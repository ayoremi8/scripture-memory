import { displayUnitsOf, unitsOf, type AnswerResult } from "../../core/answers.js";
import { LANGUAGE_META, type LanguageCode } from "../../core/types.js";

/**
 * Marks exactly what the checker marked, from its 1-based positions. Nothing here
 * re-derives the comparison: a display that disagrees with the verdict is worse
 * than no display.
 *
 * Past a handful, positions become a wall of digits that says nothing the
 * highlighting does not, so we give the count and where the trouble starts.
 */
const MAX_LISTED = 6;

function describeMismatches(positions: readonly number[]): string {
  if (positions.length === 1) return `1 wrong at position ${positions[0]}`;
  if (positions.length <= MAX_LISTED) return `${positions.length} wrong at positions ${positions.join(", ")}`;
  return `${positions.length} wrong, from position ${positions[0]}`;
}

export function Feedback({
  result,
  cardText,
  language,
}: {
  result: AnswerResult;
  cardText: string;
  language: LanguageCode;
}) {
  const meta = LANGUAGE_META[language];
  const expected = displayUnitsOf(cardText, language);
  const wrong = new Set(result.mismatches);
  const missingFrom = result.missingFrom;
  const joiner = result.mode === "words" ? " " : "";

  return (
    <div className="space-y-4">
      <p className="text-[length:var(--text-2xs)] uppercase tracking-[0.14em] text-[color:var(--text-secondary)]">
        {result.correct
          ? "Correct"
          : result.wrongScript
            ? "Wrong script"
            : `${expected.length - result.mismatchCount - result.missingCount} of ${expected.length} ${result.mode === "words" ? "words" : "characters"} matched`}
      </p>

      <p lang={meta.bcp47} dir={meta.direction} className="scripture text-[length:var(--text-lg)]">
        {expected.map((unit, i) => {
          const position = i + 1;
          const isWrong = wrong.has(position);
          const isMissing = missingFrom !== null && position >= missingFrom;
          return (
            <span
              key={position}
              className={
                isWrong
                  ? "rounded bg-[color:var(--color-recall-again)]/16 px-0.5 text-[color:var(--color-recall-again)]"
                  : isMissing
                    ? "opacity-35"
                    : undefined
              }
              title={isWrong ? `Position ${position}` : isMissing ? `Missing from ${missingFrom}` : undefined}
            >
              {unit}
              {i < expected.length - 1 ? joiner : ""}
            </span>
          );
        })}
      </p>

      {!result.correct && (
        <p className="text-[length:var(--text-xs)] text-[color:var(--text-secondary)]">
          {result.wrongScript
            ? "Every character is a traditional variant of the card's simplified form. Script conversion is not performed, so this counts as incorrect rather than partial."
            : [
                result.mismatchCount > 0 && describeMismatches(result.mismatches),
                result.missingCount > 0 && `${result.missingCount} missing from position ${result.missingFrom}`,
                result.extraCount > 0 && `${result.extraCount} past the end of the verse`,
              ]
                .filter(Boolean)
                .join(". ")}
        </p>
      )}
    </div>
  );
}
