import { useState } from "react";
import { daysBetween } from "../../core/day.js";
import type { Day } from "../../core/types.js";

/**
 * The rules require moving the date by an arbitrary number of days without
 * editing code or system settings. Submit is an arrow that looks like a button,
 * because a word that reads as part of the sentence does not get pressed.
 */
export function DateControl({
  today,
  realToday,
  onAdvance,
  onReset,
}: {
  today: Day;
  realToday: Day;
  onAdvance: (days: number) => void;
  onReset: () => void;
}) {
  const [amount, setAmount] = useState("1");
  const offset = daysBetween(realToday, today);
  const parsed = Number.parseInt(amount, 10);
  const valid = Number.isFinite(parsed) && parsed !== 0;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[length:var(--text-xs)]">
      <span className="tabular-nums text-[color:var(--text-secondary)]">
        {/* The only node holding the date alone, unmixed with the offset badge. */}
        <time dateTime={today}>{today}</time>
        {offset !== 0 && (
          <span className="ms-2 rounded-full bg-[color:var(--color-accent-500)]/12 px-2 py-0.5 text-[color:var(--color-accent-600)]">
            {offset > 0 ? "+" : ""}
            {offset}d
          </span>
        )}
      </span>

      <span className="h-4 w-px bg-[color:var(--rule)]" aria-hidden />

      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) onAdvance(parsed);
        }}
      >
        <label htmlFor="advance-days" className="text-[color:var(--text-secondary)]">
          Jump
        </label>
        <input
          id="advance-days"
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-14 rounded-md border border-[color:var(--rule)] bg-transparent px-2 py-1 text-right tabular-nums"
        />
        <span className="text-[color:var(--text-secondary)]">days</span>
        <button
          type="submit"
          disabled={!valid}
          aria-label={`Jump ${parsed || 0} days`}
          className="rounded-md border border-[color:var(--color-accent-500)] px-2.5 py-1 leading-none text-[color:var(--color-accent-600)] transition-colors hover:bg-[color:var(--color-accent-500)]/12 disabled:border-[color:var(--rule)] disabled:text-[color:var(--text-secondary)] disabled:opacity-40"
        >
          <span aria-hidden>&#8594;</span>
        </button>
      </form>

      {/* The rule table's own intervals, so the jumps that matter are one click. */}
      {[1, 3, 7, 21, 60].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onAdvance(n)}
          className="rounded-md px-1.5 py-1 tabular-nums text-[color:var(--text-secondary)] transition-colors hover:text-[color:var(--text-primary)]"
        >
          +{n}
        </button>
      ))}

      {offset !== 0 && (
        <button
          type="button"
          onClick={onReset}
          className="rounded-md px-1.5 py-1 text-[color:var(--color-accent-600)] transition-opacity hover:opacity-70"
        >
          today
        </button>
      )}
    </div>
  );
}
