/** Synthetic learners. Randomness is seeded and passed in, so runs reproduce. */

import type { CardState, Grade } from "../core/types.js";

/** Deterministic PRNG (mulberry32). Same seed, same run, forever. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Learner {
  readonly name: string;
  /** Probability this learner recalls a card, given how well established it is. */
  grade(card: CardState, random: () => number): Grade;
  /** Whether they sit down to study at all on a given day. */
  studiesOn(dayIndex: number, random: () => number): boolean;
}

/** Recall improves with reps and decays with interval length. */
function recallProbability(card: CardState, skill: number): number {
  const strength = Math.min(1, card.reps / 6) * skill;
  const strain = Math.min(1, card.intervalDays / 30);
  return Math.max(0.05, Math.min(0.98, 0.45 + 0.5 * strength - 0.25 * strain));
}

function gradeFrom(p: number, random: () => number): Grade {
  const roll = random();
  if (roll > p) return "again";
  if (roll > p * 0.75) return "hard";
  if (roll > p * 0.25) return "good";
  return "easy";
}

export const DILIGENT: Learner = {
  name: "Diligent (studies daily, recalls well)",
  grade: (card, random) => gradeFrom(recallProbability(card, 0.95), random),
  studiesOn: () => true,
};

export const REALISTIC: Learner = {
  name: "Realistic (misses about one day in five)",
  grade: (card, random) => gradeFrom(recallProbability(card, 0.75), random),
  studiesOn: (_dayIndex, random) => random() > 0.2,
};

export const STRUGGLING: Learner = {
  name: "Struggling (studies daily, forgets often)",
  grade: (card, random) => gradeFrom(recallProbability(card, 0.4), random),
  studiesOn: () => true,
};

/** The learner who vanishes for a week and comes back to a mountain of cards. */
export const LAPSED: Learner = {
  name: "Lapsed (a week away, then returns)",
  grade: (card, random) => gradeFrom(recallProbability(card, 0.6), random),
  studiesOn: (dayIndex) => dayIndex < 7 || dayIndex >= 14,
};

export const LEARNERS: readonly Learner[] = [DILIGENT, REALISTIC, STRUGGLING, LAPSED];
