import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { checkAnswer, displayUnitsOf, normaliseAnswer, unitsOf } from "./answers.js";

const KJV = "For God so loved the world, that he gave his only begotten Son.";

describe("ignore", () => {
  it("compares case-insensitively", () => {
    expect(checkAnswer("FOR GOD SO LOVED", "For God so loved", "en").correct).toBe(true);
  });

  it("trims the ends and collapses runs of whitespace", () => {
    expect(checkAnswer("   For   God \n so  loved  ", "For God so loved", "en").correct).toBe(true);
  });

  it("strips punctuation entirely", () => {
    expect(checkAnswer("For God so loved the world that he gave his only begotten Son", KJV, "en").correct).toBe(true);
  });

  it("strips the Arabic comma", () => {
    expect(normaliseAnswer("كل، من", "ar")).toBe("كل من");
  });

  it("strips the danda and double danda", () => {
    expect(normaliseAnswer("पाए।", "hi")).toBe("पाए");
    expect(normaliseAnswer("पाए॥", "hi")).toBe("पाए");
  });
});

describe("normalise", () => {
  it("turns curly quotes into straight ones before stripping them", () => {
    expect(checkAnswer("‘God’s’ “word”", "'God's' \"word\"", "en").correct).toBe(true);
  });

  it("folds full-width comma and semicolon to ASCII", () => {
    expect(normaliseAnswer("神，爱；世", "zh")).toBe("神爱世");
  });

  it("treats Arabic harakat as optional", () => {
    const vocalised = "لِأَنَّهُ";
    const bare = "لأنه";
    expect(checkAnswer(bare, vocalised, "ar").correct).toBe(true);
  });

  it("survives the shadda-before-fatha ordering in the supplied corpus", () => {
    // The corpus stores U+0651 U+064E; NFC orders them U+064E U+0651. Identical on
    // screen, unequal as bytes. Both must compare equal to the unvocalised form.
    const asSupplied = "أَحَبَّ";
    const asNfc = asSupplied.normalize("NFC");
    expect(asSupplied === asNfc).toBe(false);
    expect(checkAnswer(asNfc, asSupplied, "ar").correct).toBe(true);
    expect(checkAnswer("أحب", asSupplied, "ar").correct).toBe(true);
  });

  it("treats alef wasla as plain alef and alef maqsura as yeh", () => {
    expect(checkAnswer("الله", "ٱلله", "ar").correct).toBe(true);
    expect(checkAnswer("علي", "على", "ar").correct).toBe(true);
  });

  it("treats the Devanagari nukta as optional", () => {
    expect(checkAnswer("ज़गत", "जगत", "hi").correct).toBe(true);
  });
});

describe("do not normalise", () => {
  it("does not treat traditional Chinese as equivalent to simplified", () => {
    const simplified = "神爱世人";
    const traditional = "神愛世人";
    expect(checkAnswer(traditional, simplified, "zh").correct).toBe(false);
  });
});

describe("partial credit", () => {
  it("reports word count and 1-based positions for word languages", () => {
    const result = checkAnswer("For God so hated the world", "For God so loved the world", "en");
    expect(result.mode).toBe("words");
    expect(result.correct).toBe(false);
    expect(result.mismatchCount).toBe(1);
    expect(result.mismatches).toEqual([4]);
  });

  it("reports every mismatched position, not just the first", () => {
    const result = checkAnswer("For dog so hated the word", "For God so loved the world", "en");
    expect(result.mismatches).toEqual([2, 4, 6]);
  });

  it("compares Chinese character by character and reports the count", () => {
    const result = checkAnswer("神爱世人", "神爱世界", "zh");
    expect(result.mode).toBe("characters");
    expect(result.expectedCount).toBe(4);
    expect(result.mismatchCount).toBe(1);
    expect(result.mismatches).toEqual([4]);
  });

  it("reports a missing tail from the first absent position", () => {
    const result = checkAnswer("For God so loved", "For God so loved the world", "en");
    expect(result.missingFrom).toBe(5);
    expect(result.missingCount).toBe(2);
    expect(result.mismatchCount).toBe(0);
    expect(result.correct).toBe(false);
  });

  it("counts nothing as entirely missing", () => {
    const result = checkAnswer("", "For God so loved", "en");
    expect(result.actualCount).toBe(0);
    expect(result.missingFrom).toBe(1);
    expect(result.missingCount).toBe(4);
  });

  it("reports words typed past the end of the verse", () => {
    const result = checkAnswer("For God so loved the world amen", "For God so loved the world", "en");
    expect(result.extraCount).toBe(1);
    expect(result.correct).toBe(false);
  });

  it("marks a perfect answer correct with no positions reported", () => {
    const result = checkAnswer(KJV, KJV, "en");
    expect(result).toMatchObject({ correct: true, mismatchCount: 0, missingCount: 0, extraCount: 0 });
  });
});

describe("display units stay aligned with compared units", () => {
  // The feedback marks position N using the checker's indices while rendering the
  // original text. If those two ever drift, the wrong word gets highlighted, which
  // is a lie the interface tells confidently. This pins it across the real corpus.
  const verses: { text: Record<string, string> }[] = JSON.parse(
    readFileSync(new URL("../corpus/generated/verses.json", import.meta.url), "utf8"),
  );

  for (const language of ["en", "zh", "ar", "hi"] as const) {
    it(`aligns for every ${language} card`, () => {
      for (const verse of verses) {
        const text = verse.text[language];
        if (text === undefined) continue;
        expect(displayUnitsOf(text, language)).toHaveLength(unitsOf(text, language).length);
      }
    });
  }
});
