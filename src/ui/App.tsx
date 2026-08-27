import { useEffect, useRef, useState } from "react";
import { daysBetween } from "../core/day.js";
import { RULES } from "../core/rules.js";
import { LANGUAGES, LANGUAGE_META, type Day } from "../core/types.js";
import { useSession, VERSES, ZH_VARIANTS, type SessionState } from "./session.js";
import { useTheme } from "./theme.js";
import { DateControl } from "./components/DateControl.js";
import { ThemeToggle } from "./components/ThemeToggle.js";
import { ReviewScreen } from "./components/ReviewScreen.js";

export function App({ realToday }: { realToday: Day }) {
  const { state, dispatch, deck, queue, backlog } = useSession(realToday);
  const { theme, toggle } = useTheme();

  /**
   * Moving the date is the one control whose effect is usually invisible: if
   * cards were already overdue, three more days changes nothing you can see.
   * This reports the consequence, including when it is nothing.
   */
  const [jump, setJump] = useState<string | null>(null);

  /**
   * One click, undoable. `window.confirm()` returns false unconditionally in a
   * sandboxed frame, so the button silently did nothing. Nothing here is
   * irreversible enough to be worth a dialog, and the snapshot is a few kilobytes.
   */
  const [undoable, setUndoable] = useState<SessionState | null>(null);
  /** Bumped whenever the session is replaced wholesale, to remount the review screen. */
  const [generation, setGeneration] = useState(0);
  const previousDay = useRef(state.today);

  // The offer expires; the reset does not.
  useEffect(() => {
    if (undoable === null) return;
    const timer = setTimeout(() => setUndoable(null), 12000);
    return () => clearTimeout(timer);
  }, [undoable]);

  useEffect(() => {
    const from = previousDay.current;
    if (from === state.today) return;
    previousDay.current = state.today;

    const days = daysBetween(from, state.today);
    const cards = Object.values(state.cards).filter((c) => c.language === state.language);
    const cameDue = cards.filter((c) => c.dueOn > from && c.dueOn <= state.today).length;
    const alreadyWaiting = cards.filter((c) => c.dueOn <= from).length;

    const when = days > 0 ? `${days} day${days === 1 ? "" : "s"} later` : `back ${-days} day${days === -1 ? "" : "s"}`;
    const what =
      cameDue > 0
        ? `${cameDue} card${cameDue === 1 ? "" : "s"} came due`
        : alreadyWaiting > 0
          ? `nothing new came due, ${alreadyWaiting} still waiting`
          : "nothing came due";
    setJump(`${when.charAt(0).toUpperCase()}${when.slice(1)}. ${what.charAt(0).toUpperCase()}${what.slice(1)}.`);
  }, [state.today, state.cards, state.language]);

  // A reset moves the date too, so its own message wins over the jump narration.
  useEffect(() => {
    if (undoable !== null) setJump(null);
  }, [undoable]);
  const card = queue[0];
  const verse = card === undefined ? undefined : VERSES.find((v) => v.id === card.verseId);

  /** A schedule you can only inspect by clicking through it is uncheckable. */
  const downloadLog = () => {
    const blob = new Blob([JSON.stringify(state.reviews, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `scripture-memory-reviews-${state.today}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const established = deck.filter((c) => c.box >= 3).length;
  const finished = deck.filter((c) => c.box === RULES.maxBox).length;

  return (
    <div className="mx-auto min-h-dvh max-w-[62ch] px-6 py-12">
      <header className="mb-12 space-y-5">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="text-[length:var(--text-lg)] font-medium tracking-tight">Scripture Memory</h1>
          <div className="flex items-center gap-4">
            <p className="text-[length:var(--text-2xs)] tabular-nums uppercase tracking-[0.14em] text-[color:var(--text-secondary)]">
              {queue.length} due
              {backlog > 0 && ` · ${backlog} held back`}
            </p>
            <ThemeToggle theme={theme} onToggle={toggle} />
          </div>
        </div>

        <DateControl
          today={state.today}
          realToday={state.realToday}
          onAdvance={(days) => dispatch({ type: "advance", days })}
          onReset={() => dispatch({ type: "goToRealToday" })}
        />

        {undoable !== null ? (
            <p className="rise-in text-[length:var(--text-xs)] text-[color:var(--color-notice)]">
              Everything is back to box 0 on {state.today}.
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: "restore", state: undoable });
                  setGeneration((n) => n + 1);
                  setUndoable(null);
                }}
                className="ms-2 underline underline-offset-2 transition-opacity hover:opacity-70"
              >
                undo
              </button>
            </p>
          ) : jump !== null ? (
            <p className="rise-in text-[length:var(--text-xs)] text-[color:var(--color-notice)]">
              {jump}
            </p>
          ) : null}
        

        <div role="radiogroup" aria-label="Language" className="flex flex-wrap items-center gap-1.5">
          {LANGUAGES.map((code) => {
            const meta = LANGUAGE_META[code];
            const on = state.language === code;
            return (
              <button
                key={code}
                type="button"
                aria-pressed={on}
                onClick={() => dispatch({ type: "setLanguage", language: code })}
                className={`rounded-full border px-3 py-1 text-[length:var(--text-2xs)] transition-colors ${
                  on
                    ? "border-[color:var(--color-accent-500)] bg-[color:var(--color-accent-500)]/10 text-[color:var(--color-accent-600)]"
                    : "border-transparent text-[color:var(--text-secondary)] hover:border-[color:var(--rule)] hover:text-[color:var(--text-primary)]"
                }`}
              >
                <span lang={meta.bcp47} dir={meta.direction} className="endonym">
                  {meta.endonym}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      <main>
        {card !== undefined && verse !== undefined ? (
          <ReviewScreen
            /*
             * Card identity alone is not enough, twice over. Reset and undo leave
             * you on a card you may already have been looking at (`generation`),
             * and `again` schedules for the same day, so the card returns to the
             * head of the queue unchanged (`reps`). Without both, the verse stays
             * revealed with the old answer still in the box.
             */
            key={`${generation}:${card.verseId}:${card.language}:${card.reps}`}
            card={card}
            verse={verse}
            today={state.today}
            variants={ZH_VARIANTS}
            onGrade={(grade, result, mode) => {
              setJump(null);
              dispatch({
                type: "grade",
                card,
                grade,
                at: new Date().toISOString(),
                ...(result === null
                  ? {}
                  : {
                      answer: {
                        mode,
                        correct: result.correct,
                        wrongScript: result.wrongScript,
                        expectedCount: result.expectedCount,
                        mismatchCount: result.mismatchCount,
                        missingCount: result.missingCount,
                        extraCount: result.extraCount,
                      },
                    }),
              });
            }}
          />
        ) : (
          <div className="space-y-5 py-8">
            <p className="text-[length:var(--text-lg)]">Nothing is due.</p>
            <p className="max-w-[46ch] text-[length:var(--text-sm)] text-[color:var(--text-secondary)]">
              {`${established} of ${deck.length} cards are at box 3 or higher, ${finished} at box ${RULES.maxBox}. Advance the date to bring the next one round.`}
            </p>
          </div>
        )}
      </main>

      <footer className="mt-16 flex items-center justify-between border-t border-[color:var(--rule)] pt-5 text-[length:var(--text-2xs)] text-[color:var(--text-secondary)]">
        <span className="tabular-nums">
          {deck.length} cards · {established} at box 3+ · {finished} at box {RULES.maxBox}
          {state.reviews.length > 0 &&
            ` · ${state.reviews.length} review${state.reviews.length === 1 ? "" : "s"} logged`}
        </span>
        <span className="flex items-center gap-4">
          {state.reviews.length > 0 && (
            <button type="button" onClick={downloadLog} className="transition-colors hover:text-[color:var(--text-primary)]">
              export log
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setUndoable(state);
              setGeneration((n) => n + 1);
              dispatch({ type: "reset" });
            }}
            className="transition-colors hover:text-[color:var(--text-primary)]"
          >
            reset
          </button>
        </span>
      </footer>
    </div>
  );
}
