import { Fragment, useMemo, useState } from "react";
import { comparisonModeFor } from "../../core/answers.js";
import { LANGUAGE_META, type LanguageCode } from "../../core/types.js";

/**
 * Two ways in, because typing is not available to most reviewers. A textarea with
 * `lang="ar"` still receives whatever the OS keyboard sends, and Mandarin needs a
 * pinyin IME to produce Han at all. Tap mode works in all four scripts and the
 * checker is untouched, since it still receives a string.
 */

/** Deterministic shuffle, so a card looks the same every time it is shown. */
function shuffle<T>(items: readonly T[], seed: string): T[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    const j = Math.abs(h) % (i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/**
 * Taken from the original verse, not the normalised form, so the chips read the
 * way the verse looks. The checker normalises them on the way back in.
 */
export function chipsFor(text: string, language: LanguageCode): string[] {
  if (comparisonModeFor(language) === "words") {
    return text.split(/\s+/).filter((w) => w.length > 0);
  }
  // Han is compared character by character. Punctuation is ignored by the
  // checker, so it would only be noise as a chip.
  return Array.from(text).filter((c) => !/[\s\p{P}]/u.test(c));
}

export function AnswerInput({
  cardText,
  language,
  cardKey,
  value,
  onChange,
  disabled,
  onSubmit,
  onModeChange,
}: {
  cardText: string;
  language: LanguageCode;
  cardKey: string;
  value: string;
  onChange: (next: string) => void;
  disabled: boolean;
  onSubmit: () => void;
  onModeChange: (mode: "type" | "tap") => void;
}) {
  const meta = LANGUAGE_META[language];
  const joiner = comparisonModeFor(language) === "words" ? " " : "";
  // Latin keyboards can type English; for the rest, tapping is what works.
  const [mode, setMode] = useState<"type" | "tap">(language === "en" ? "type" : "tap");
  const [picked, setPicked] = useState<number[]>([]);

  const chips = useMemo(() => shuffle(chipsFor(cardText, language), cardKey), [cardText, language, cardKey]);
  const used = useMemo(() => new Set(picked), [picked]);

  const setPickedAnd = (next: number[]) => {
    setPicked(next);
    onChange(next.map((i) => chips[i]).join(joiner));
  };

  const switchMode = (next: "type" | "tap") => {
    setMode(next);
    onModeChange(next);
    setPicked([]);
    onChange("");
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1 text-[length:var(--text-2xs)]">
        {(["type", "tap"] as const).map((m) => (
          <button
            key={m}
            type="button"
            disabled={disabled}
            onClick={() => switchMode(m)}
            aria-pressed={mode === m}
            className={`rounded-full px-3 py-1 uppercase tracking-[0.12em] transition-colors ${
              mode === m
                ? "bg-[color:var(--color-accent-500)]/12 text-[color:var(--color-accent-600)]"
                : "text-[color:var(--text-secondary)] hover:text-[color:var(--text-primary)]"
            }`}
          >
            {m === "type" ? "Type" : "Tap"}
          </button>
        ))}
        {mode === "type" && language !== "en" && (
          <span className="ml-2 text-[color:var(--text-secondary)]">
            needs {meta.englishName} keyboard
          </span>
        )}
      </div>

      {mode === "type" ? (
        <textarea
          lang={meta.bcp47}
          dir={meta.direction}
          value={value}
          readOnly={disabled}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !disabled) {
              e.preventDefault();
              onSubmit();
            }
          }}
          rows={4}
          placeholder={disabled ? "" : "Recite it from memory"}
          className="scripture w-full resize-none rounded-[var(--radius-card)] border border-[color:var(--rule)] bg-[color:var(--paper-raised)] p-6 text-[length:var(--text-lg)] shadow-[var(--shadow-card)] outline-none transition-colors focus:border-[color:var(--color-accent-500)] read-only:opacity-60"
        />
      ) : (
        <div className="space-y-4">
          <div
            lang={meta.bcp47}
            dir={meta.direction}
            className="scripture min-h-[7.5rem] rounded-[var(--radius-card)] border border-[color:var(--rule)] bg-[color:var(--paper-raised)] p-6 text-[length:var(--text-lg)] shadow-[var(--shadow-card)]"
          >
            {picked.length === 0 ? (
              <span className="text-[color:var(--text-secondary)] opacity-60">
                Tap the pieces back into order
              </span>
            ) : (
              picked.map((chipIndex, position) => (
                // The separator sits between the buttons: a trailing space inside
                // an inline box is collapsed away, running every word together.
                <Fragment key={`${chipIndex}-${position}`}>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setPickedAnd(picked.filter((_, n) => n !== position))}
                    className="rounded transition-colors hover:bg-[color:var(--color-recall-again)]/12"
                    title="Remove"
                  >
                    {chips[chipIndex]}
                  </button>
                  {position < picked.length - 1 && joiner !== "" ? " " : null}
                </Fragment>
              ))
            )}
          </div>

          <div lang={meta.bcp47} dir={meta.direction} className="flex flex-wrap gap-1.5">
            {chips.map((chip, i) =>
              used.has(i) ? null : (
                <button
                  key={i}
                  type="button"
                  disabled={disabled}
                  onClick={() => setPickedAnd([...picked, i])}
                  className="scripture fade-in rounded-lg border border-[color:var(--rule)] bg-[color:var(--paper-raised)] px-2.5 py-1.5 text-[length:var(--text-sm)] transition-colors hover:border-[color:var(--color-accent-500)]"
                >
                  {chip}
                </button>
              ),
            )}
          </div>
        </div>
      )}
    </div>
  );
}
