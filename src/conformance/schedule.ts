/**
 * B_Check_Schedule: every card starts at box 0 on 2026-09-01, and each grade is
 * applied on the day the card comes due. `review` takes the day as an argument,
 * so replaying a sequence needs no mocking and no fake timers.
 */

import { day } from "../core/day.js";
import { newCard, review } from "../core/scheduler.js";
import type { Grade } from "../core/types.js";
import { classify, compare, type CaseResult, type Delta } from "./types.js";

const START = day("2026-09-01");

export interface ScheduleCase {
  readonly id: string;
  readonly grades: readonly Grade[];
  readonly expect: { readonly box: number; readonly dueOn: string };
}

export function runScheduleCase(c: ScheduleCase, gaps: ReadonlyMap<string, string>): CaseResult {
  let card = newCard("check", "Check 1:1", "en", START);
  const trace: string[] = [];
  for (const grade of c.grades) {
    card = review(card, grade, card.dueOn);
    trace.push(`${grade}->box${card.box} +${card.intervalDays}d ${card.dueOn}`);
  }
  const deltas: Delta[] = compare(c.expect, { box: card.box, dueOn: card.dueOn });
  return classify(c.id, "schedule", `${c.grades.join(", ")}`, deltas, gaps);
}
