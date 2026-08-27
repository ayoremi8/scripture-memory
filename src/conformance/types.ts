export type Outcome = "pass" | "fail" | "known-gap";

export interface Delta {
  readonly field: string;
  readonly expected: unknown;
  readonly actual: unknown;
}

export interface CaseResult {
  readonly id: string;
  readonly suite: "schedule" | "answers";
  readonly description: string;
  readonly outcome: Outcome;
  readonly deltas: readonly Delta[];
  readonly gapReason?: string;
}

/** A failure we have looked at and decided not to close. Needs a written reason. */
export interface DeclaredGap {
  readonly caseId: string;
  readonly reason: string;
}

export function classify(
  id: string,
  suite: CaseResult["suite"],
  description: string,
  deltas: readonly Delta[],
  gaps: ReadonlyMap<string, string>,
): CaseResult {
  if (deltas.length === 0) return { id, suite, description, outcome: "pass", deltas: [] };
  const reason = gaps.get(id);
  return reason === undefined
    ? { id, suite, description, outcome: "fail", deltas }
    : { id, suite, description, outcome: "known-gap", deltas, gapReason: reason };
}

export function compare(expected: Record<string, unknown>, actual: Record<string, unknown>): Delta[] {
  const deltas: Delta[] = [];
  for (const [field, want] of Object.entries(expected)) {
    const got = actual[field];
    const same = Array.isArray(want) ? JSON.stringify(want) === JSON.stringify(got) : Object.is(want, got);
    if (!same) deltas.push({ field, expected: want, actual: got });
  }
  return deltas;
}
