import { useEffect } from "react";
import { review } from "../../core/scheduler.js";
import { GRADES, type CardState, type Day, type Grade } from "../../core/types.js";

/**
 * An ordered scale, monochrome at rest so the eye goes to the words and the
 * intervals. Colour appears only under the pointer, on the grade about to be
 * chosen, which is the one moment it carries information.
 */

const TINT: Record<Grade, string> = {
  again: "var(--color-recall-again)",
  hard: "var(--color-recall-hard)",
  good: "var(--color-recall-good)",
  easy: "var(--color-recall-easy)",
};

export function GradeButtons({
  card,
  today,
  onGrade,
}: {
  card: CardState;
  today: Day;
  onGrade: (grade: Grade) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target !== null && /^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
      const index = Number.parseInt(e.key, 10) - 1;
      const grade = GRADES[index];
      if (grade !== undefined) {
        e.preventDefault();
        onGrade(grade);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onGrade]);

  return (
    <div>
      <p className="mb-3 text-[length:var(--text-2xs)] uppercase tracking-[0.14em] text-[color:var(--text-secondary)]">
        How did that go?
      </p>
      <div className="flex flex-wrap gap-x-1 gap-y-2">
        {GRADES.map((grade, i) => {
          // The rule table is pure, so each button states its own consequence.
          const next = review(card, grade, today);
          return (
            <button
              key={grade}
              type="button"
              // The visible text computes to "1againbox 0 · today", so spell it out.
              aria-label={`Grade ${grade}: card moves to box ${next.box}, next review ${
                next.intervalDays === 0 ? "later today" : `in ${next.intervalDays} days`
              }. Shortcut ${i + 1}.`}
              onClick={() => onGrade(grade)}
              style={{ "--tint": TINT[grade] } as React.CSSProperties}
              className="group flex min-w-[6.5rem] flex-1 items-baseline gap-2 whitespace-nowrap rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-[color:var(--tint)]/10 focus-visible:bg-[color:var(--tint)]/10"
            >
              <span className="text-[length:var(--text-2xs)] tabular-nums text-[color:var(--text-secondary)] transition-colors group-hover:text-[color:var(--tint)]">
                {i + 1}
              </span>
              <span className="flex-1">
                <span className="block text-[length:var(--text-sm)] capitalize leading-tight">{grade}</span>
                <span className="block text-[length:var(--text-2xs)] tabular-nums text-[color:var(--text-secondary)]">
                  box {next.box} · {next.intervalDays === 0 ? "today" : `${next.intervalDays}d`}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
