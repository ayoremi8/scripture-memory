/**
 * The organisers' rules, from the B_Rules tab. The only file that encodes them.
 *
 * Fixed intervals by box, no ease factor and no per-card drift, so the next due
 * date is a function of (box, grade) alone.
 */

import type { Grade } from "./types.js";

export interface RuleTable {
  /** Interval in days by box. Box 0 is 0: due again the same day. */
  readonly boxIntervals: readonly number[];
  readonly maxBox: number;
  /** `hard` keeps the box and takes this fraction of its interval, floored. */
  readonly hardFactor: number;
  /** Floor for the above, which is what makes `hard` at box 0 a 1-day card. */
  readonly hardMinimumDays: number;
  /** Box movement per grade. `reset` sends the card to box 0. */
  readonly boxDelta: Readonly<Record<Grade, number | "reset">>;
  /** Reviews allowed in one day. The rest roll forward and grow more overdue. */
  readonly dailyCap: number;
}

export const RULES: RuleTable = {
  boxIntervals: [0, 1, 3, 7, 21, 60],
  maxBox: 5,
  hardFactor: 0.6,
  hardMinimumDays: 1,
  boxDelta: { again: "reset", hard: 0, good: 1, easy: 2 },
  dailyCap: 20,
};

export function intervalForBox(box: number, rules: RuleTable = RULES): number {
  const clamped = Math.min(Math.max(0, box), rules.maxBox);
  const interval = rules.boxIntervals[clamped];
  if (interval === undefined) throw new Error(`No interval defined for box ${box}`);
  return interval;
}
