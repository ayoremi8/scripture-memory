import { describe, expect, it } from "vitest";
import { addDays, day, daysBetween } from "./day.js";
import { dueQueue, isDue, newCard, review } from "./scheduler.js";
import { RULES, intervalForBox } from "./rules.js";
import type { CardState, Grade } from "./types.js";

const D0 = day("2026-01-01");
const card = (over: Partial<CardState> = {}): CardState => ({
  ...newCard("john-3-16", "John 3:16", "en", D0),
  ...over,
});

describe("day arithmetic", () => {
  it("crosses month, year, and leap boundaries", () => {
    expect(addDays(day("2026-01-31"), 1)).toBe("2026-02-01");
    expect(addDays(day("2026-12-31"), 1)).toBe("2027-01-01");
    expect(addDays(day("2028-02-28"), 1)).toBe("2028-02-29");
  });

  it("rejects malformed and impossible dates rather than coercing them", () => {
    expect(() => day("2026-1-1")).toThrow();
    expect(() => day("2026-02-30")).toThrow();
    expect(() => day("tomorrow")).toThrow();
  });
});

describe("box intervals", () => {
  it("matches the rule table exactly", () => {
    expect([0, 1, 2, 3, 4, 5].map((b) => intervalForBox(b))).toEqual([0, 1, 3, 7, 21, 60]);
  });
});

describe("grades", () => {
  it("starts a new card at box 0, due immediately", () => {
    const c = newCard("john-3-16", "John 3:16", "en", D0);
    expect(c.box).toBe(0);
    expect(c.dueOn).toBe(D0);
    expect(isDue(c, D0)).toBe(true);
  });

  it("again resets the box to 0 and makes the card due the same day", () => {
    const c = review(card({ box: 4 }), "again", D0);
    expect(c.box).toBe(0);
    expect(c.intervalDays).toBe(0);
    expect(c.dueOn).toBe(D0);
    expect(c.lapses).toBe(1);
  });

  it("good moves up one box and takes that box's interval", () => {
    expect(review(card({ box: 0 }), "good", D0)).toMatchObject({ box: 1, intervalDays: 1, dueOn: "2026-01-02" });
    expect(review(card({ box: 2 }), "good", D0)).toMatchObject({ box: 3, intervalDays: 7, dueOn: "2026-01-08" });
  });

  it("easy moves up two boxes", () => {
    expect(review(card({ box: 0 }), "easy", D0)).toMatchObject({ box: 2, intervalDays: 3 });
    expect(review(card({ box: 1 }), "easy", D0)).toMatchObject({ box: 3, intervalDays: 7 });
  });

  it("caps good and easy at box 5", () => {
    expect(review(card({ box: 5 }), "good", D0).box).toBe(5);
    expect(review(card({ box: 4 }), "easy", D0).box).toBe(5);
    expect(review(card({ box: 5 }), "easy", D0)).toMatchObject({ box: 5, intervalDays: 60 });
  });

  it("hard keeps the box and takes 60 percent of its interval, floored", () => {
    const expected = [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 4],
      [4, 12],
      [5, 36],
    ] as const;
    for (const [box, days] of expected) {
      const c = review(card({ box }), "hard", D0);
      expect({ box: c.box, intervalDays: c.intervalDays }).toEqual({ box, intervalDays: days });
    }
  });

  it("never lets hard fall below one day", () => {
    for (const box of [0, 1, 2]) {
      expect(review(card({ box }), "hard", D0).intervalDays).toBe(RULES.hardMinimumDays);
    }
  });

  it("counts a lapse only for again", () => {
    for (const grade of ["hard", "good", "easy"] as Grade[]) {
      expect(review(card({ lapses: 2 }), grade, D0).lapses).toBe(2);
    }
  });
});

describe("next due date", () => {
  it("counts from the review date, not the due date, so lateness does not compound", () => {
    const late = card({ box: 1, dueOn: D0 });
    const reviewedOn = addDays(D0, 10);
    const next = review(late, "good", reviewedOn);
    expect(next.dueOn).toBe(addDays(reviewedOn, 3));
  });

  it("never schedules into the past", () => {
    for (const grade of ["again", "hard", "good", "easy"] as Grade[]) {
      for (const box of [0, 1, 2, 3, 4, 5]) {
        expect(daysBetween(D0, review(card({ box }), grade, D0).dueOn)).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe("daily queue", () => {
  it("orders by most overdue, then lowest box, then reference A to Z", () => {
    const on = day("2026-01-10");
    const cards = [
      card({ verseId: "c", reference: "Psalm 23:1", box: 2, dueOn: day("2026-01-10") }),
      card({ verseId: "a", reference: "Isaiah 40:31", box: 2, dueOn: day("2026-01-10") }),
      card({ verseId: "b", reference: "Romans 8:28", box: 0, dueOn: day("2026-01-10") }),
      card({ verseId: "d", reference: "Matthew 28:19", box: 4, dueOn: day("2026-01-01") }),
    ];
    expect(dueQueue(cards, on).map((c) => c.reference)).toEqual([
      "Matthew 28:19", // 9 days overdue
      "Romans 8:28", // due today, box 0
      "Isaiah 40:31", // due today, box 2, I before P
      "Psalm 23:1",
    ]);
  });

  it("caps the day at 20 cards and leaves the rest to grow more overdue", () => {
    const cards = Array.from({ length: 32 }, (_, i) =>
      card({ verseId: `v${i}`, reference: `Ref ${String(i).padStart(2, "0")}`, dueOn: D0 }),
    );
    expect(dueQueue(cards, D0)).toHaveLength(RULES.dailyCap);
  });

  it("excludes cards that are not yet due", () => {
    const cards = [card({ dueOn: D0 }), card({ verseId: "later", dueOn: addDays(D0, 1) })];
    expect(dueQueue(cards, D0)).toHaveLength(1);
  });

  it("is deterministic regardless of input order", () => {
    const cards = [
      card({ verseId: "a", reference: "Psalm 23:1", language: "ar" }),
      card({ verseId: "a", reference: "Psalm 23:1", language: "en" }),
      card({ verseId: "b", reference: "John 3:16", language: "hi" }),
    ];
    const key = (c: CardState) => `${c.reference}:${c.language}`;
    expect(dueQueue(cards, D0).map(key)).toEqual(dueQueue([...cards].reverse(), D0).map(key));
  });
});
