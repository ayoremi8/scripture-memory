import { describe, expect, it, vi } from "vitest";
import { day } from "../core/day.js";
import { RULES } from "../core/rules.js";
import { newCard } from "../core/scheduler.js";
import type { CardState } from "../core/types.js";
import { hydrate, initialState, reducer, type SessionState } from "./session.js";

const TODAY = day("2026-09-01");
const fresh = () => initialState(TODAY);

function cardIn(state: SessionState, verseId: string, language = "en") {
  const card = state.cards[`${verseId}:${language}`];
  if (card === undefined) throw new Error(`no card ${verseId}:${language}`);
  return card;
}

describe("initial state", () => {
  it("starts every card in the corpus at box 0, due immediately", () => {
    const s = fresh();
    const cards = Object.values(s.cards);
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) {
      expect(c.box).toBe(0);
      expect(c.dueOn).toBe(TODAY);
      expect(c.reps).toBe(0);
    }
  });

  it("defaults to English", () => {
    expect(fresh().language).toBe("en");
  });

  it("gives every card a reference, which the queue ordering rule sorts on", () => {
    for (const c of Object.values(fresh().cards)) {
      expect(c.reference).not.toBe("");
    }
  });

  it("starts with an empty review log", () => {
    expect(fresh().reviews).toEqual([]);
  });
});

describe("grade", () => {
  const graded = (grade: Parameters<typeof reducer>[1] extends never ? never : "good") =>
    reducer(fresh(), { type: "grade", card: cardIn(fresh(), "john-3-16"), grade, at: "2026-09-01T10:00:00Z" });

  it("moves the card and leaves every other card alone", () => {
    const before = fresh();
    const after = graded("good");
    expect(cardIn(after, "john-3-16").box).toBe(1);
    expect(cardIn(after, "psalm-23-1")).toEqual(cardIn(before, "psalm-23-1"));
  });

  it("appends exactly one review event", () => {
    expect(graded("good").reviews).toHaveLength(1);
  });

  it("records both clocks: the wall time and the simulated day", () => {
    const event = graded("good").reviews[0]!;
    expect(event.at).toBe("2026-09-01T10:00:00Z");
    expect(event.on).toBe(TODAY);
  });

  it("records the box transition, not just the destination", () => {
    const event = graded("good").reviews[0]!;
    expect(event.boxBefore).toBe(0);
    expect(event.boxAfter).toBe(1);
  });

  it("omits the answer block when the reviewer revealed instead of answering", () => {
    expect(graded("good").reviews[0]!.answer).toBeUndefined();
  });

  it("keeps the answer block when one was given", () => {
    const answer = {
      mode: "tap" as const,
      correct: false,
      wrongScript: false,
      expectedCount: 10,
      mismatchCount: 1,
      missingCount: 0,
      extraCount: 0,
    };
    const after = reducer(fresh(), {
      type: "grade",
      card: cardIn(fresh(), "john-3-16"),
      grade: "hard",
      at: "2026-09-01T10:00:00Z",
      answer,
    });
    expect(after.reviews[0]!.answer).toEqual(answer);
  });

  it("never mutates the state it was given", () => {
    const before = fresh();
    const snapshot = JSON.stringify(before);
    reducer(before, { type: "grade", card: cardIn(before, "john-3-16"), grade: "easy", at: "x" });
    expect(JSON.stringify(before)).toBe(snapshot);
  });
});

describe("advance", () => {
  it("moves the day forward without touching any card", () => {
    const before = fresh();
    const after = reducer(before, { type: "advance", days: 30 });
    expect(after.today).toBe("2026-10-01");
    expect(after.cards).toEqual(before.cards);
  });

  it("goes backwards too, because checking a schedule needs both directions", () => {
    expect(reducer(fresh(), { type: "advance", days: -5 }).today).toBe("2026-08-27");
  });

  it("leaves realToday alone, so 'back to today' always has somewhere to go", () => {
    const after = reducer(fresh(), { type: "advance", days: 400 });
    expect(after.realToday).toBe(TODAY);
    expect(reducer(after, { type: "goToRealToday" }).today).toBe(TODAY);
  });
});

describe("language", () => {
  it("selects exactly one language at a time", () => {
    const after = reducer(fresh(), { type: "setLanguage", language: "ar" });
    expect(after.language).toBe("ar");
  });

  it("does not disturb the deck", () => {
    const before = fresh();
    expect(reducer(before, { type: "setLanguage", language: "hi" }).cards).toEqual(before.cards);
  });
});

describe("reset and undo", () => {
  const worked = (): SessionState => {
    let s: SessionState = fresh();
    s = reducer(s, { type: "setLanguage", language: "ar" });
    s = reducer(s, { type: "advance", days: 63 });
    s = reducer(s, { type: "grade", card: cardIn(s, "john-3-16", "ar"), grade: "easy", at: "t" });
    return s;
  };

  it("returns the clock to the real day", () => {
    expect(reducer(worked(), { type: "reset" }).today).toBe(TODAY);
  });

  it("returns every card to box 0", () => {
    for (const c of Object.values(reducer(worked(), { type: "reset" }).cards)) {
      expect(c.box).toBe(0);
      expect(c.reps).toBe(0);
    }
  });

  it("clears the review log", () => {
    expect(reducer(worked(), { type: "reset" }).reviews).toEqual([]);
  });

  it("returns to English, because reset means reset", () => {
    expect(reducer(worked(), { type: "reset" }).language).toBe("en");
  });

  it("undo restores the clock, the cards, the log and the language together", () => {
    const before = worked();
    const after = reducer(reducer(before, { type: "reset" }), { type: "restore", state: before });
    expect(after.today).toBe(before.today);
    expect(after.language).toBe(before.language);
    expect(after.reviews).toEqual(before.reviews);
    expect(after.cards).toEqual(before.cards);
  });

  it("undo does NOT resurrect a stale realToday from a session left open overnight", () => {
    const stale: SessionState = { ...worked(), realToday: day("2020-01-01") };
    const live = reducer(fresh(), { type: "advance", days: 1 });
    expect(reducer(live, { type: "restore", state: stale }).realToday).toBe(TODAY);
  });
});

describe("hydrate", () => {
  const save = (partial: Record<string, unknown>) => JSON.stringify(partial);

  it("returns a fresh session when nothing is stored", () => {
    expect(hydrate(null, TODAY)).toEqual(fresh());
  });

  it("survives corrupt JSON rather than throwing", () => {
    expect(hydrate("{not json", TODAY).language).toBe("en");
  });

  it("survives a stored value that is not an object", () => {
    expect(hydrate("42", TODAY).language).toBe("en");
  });

  it("restores saved progress", () => {
    const worked = reducer(fresh(), { type: "grade", card: cardIn(fresh(), "john-3-16"), grade: "good", at: "t" });
    const back = hydrate(JSON.stringify(worked), TODAY);
    expect(cardIn(back, "john-3-16").box).toBe(1);
    expect(back.reviews).toHaveLength(1);
  });

  it("discards a saved card missing dueOn instead of poisoning the deck", () => {
    // The exact shape that made every card permanently un-due: JSON.stringify
    // drops an undefined field entirely, and the old loader trusted the key.
    const { dueOn: _dropped, ...broken } = cardIn(fresh(), "john-3-16") as CardState;
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const back = hydrate(save({ cards: { "john-3-16:en": broken } }), TODAY);
    expect(cardIn(back, "john-3-16").dueOn).toBe(TODAY);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("discards a card with a box outside the rule table", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const bad = { ...cardIn(fresh(), "john-3-16"), box: RULES.maxBox + 1 };
    expect(cardIn(hydrate(save({ cards: { "john-3-16:en": bad } }), TODAY), "john-3-16").box).toBe(0);
    warn.mockRestore();
  });

  it("discards a card whose dueOn is not a real calendar day", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const bad = { ...cardIn(fresh(), "john-3-16"), dueOn: "2026-02-30" };
    expect(cardIn(hydrate(save({ cards: { "john-3-16:en": bad } }), TODAY), "john-3-16").dueOn).toBe(TODAY);
    warn.mockRestore();
  });

  it("ignores saved cards for verses no longer in the corpus", () => {
    const orphan = newCard("deleted-verse", "Gone 1:1", "en", TODAY);
    const back = hydrate(save({ cards: { "deleted-verse:en": orphan } }), TODAY);
    expect(back.cards["deleted-verse:en"]).toBeUndefined();
  });

  it("accepts the legacy languages array from older builds", () => {
    expect(hydrate(save({ languages: ["hi"] }), TODAY).language).toBe("hi");
  });

  it("falls back to English when the saved language is unknown", () => {
    expect(hydrate(save({ language: "klingon" }), TODAY).language).toBe("en");
  });

  it("falls back to the real day when the saved day is nonsense", () => {
    expect(hydrate(save({ today: "yesterday" }), TODAY).today).toBe(TODAY);
  });

  // A session saved yesterday reopened today was landing on yesterday, so cards
  // that had since come due were not in the queue and the only hint was a small
  // -1d badge. Looking forward survives a reload; falling behind does not.
  it("never opens in the past, however old the saved day is", () => {
    expect(hydrate(save({ today: "2026-08-31" }), TODAY).today).toBe(TODAY);
    expect(hydrate(save({ today: "2020-01-01" }), TODAY).today).toBe(TODAY);
  });

  it("keeps a saved day that is still ahead of the real one", () => {
    expect(hydrate(save({ today: "2026-10-01" }), TODAY).today).toBe("2026-10-01");
  });

  it("always takes realToday from the live mount, never from the file", () => {
    expect(hydrate(save({ realToday: "2020-01-01" }), TODAY).realToday).toBe(TODAY);
  });

  it("tolerates a review log that is not an array", () => {
    expect(hydrate(save({ reviews: "nope" }), TODAY).reviews).toEqual([]);
  });

  it("round trips: save, load, and get the same session back", () => {
    let s: SessionState = fresh();
    s = reducer(s, { type: "setLanguage", language: "zh" });
    s = reducer(s, { type: "advance", days: 12 });
    s = reducer(s, { type: "grade", card: cardIn(s, "john-3-16", "zh"), grade: "hard", at: "t" });
    expect(hydrate(JSON.stringify(s), TODAY)).toEqual(s);
  });
});
