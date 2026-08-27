import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Verse } from "../core/types.js";
import { checkAnswer } from "../core/answers.js";
import { classify, compare, type DeclaredGap } from "./types.js";
import { runScheduleCase, type ScheduleCase } from "./schedule.js";
import { runAnswerCase, verdictFor, type AnswerCase } from "./answers.js";

const dataDir = resolve(import.meta.dirname, "../../data");
const generated = resolve(import.meta.dirname, "../corpus/generated");
const read = (name: string) => JSON.parse(readFileSync(resolve(dataDir, name), "utf8"));
const readGenerated = (name: string) => JSON.parse(readFileSync(resolve(generated, name), "utf8"));

const verses: Verse[] = readGenerated("verses.json");
const variants = new Map(Object.entries(readGenerated("zh-variants.json") as Record<string, string>));
const noGaps = new Map<string, string>();

describe("compare", () => {
  it("only checks the fields the organisers actually assert", () => {
    expect(compare({ box: 3 }, { box: 3, dueOn: "2026-01-01" })).toEqual([]);
  });

  it("reports a delta with both sides", () => {
    expect(compare({ box: 3 }, { box: 4 })).toEqual([{ field: "box", expected: 3, actual: 4 }]);
  });

  it("compares arrays by value, not identity", () => {
    expect(compare({ mismatches: [1, 2] }, { mismatches: [1, 2] })).toEqual([]);
    expect(compare({ mismatches: [1, 2] }, { mismatches: [2, 1] })).toHaveLength(1);
  });
});

describe("classify", () => {
  const gaps = new Map([["c2", "we decided not to"]]);

  it("passes when there are no deltas", () => {
    expect(classify("c1", "schedule", "d", [], gaps).outcome).toBe("pass");
  });

  it("fails an undeclared delta", () => {
    expect(classify("c1", "schedule", "d", [{ field: "box", expected: 1, actual: 2 }], gaps).outcome).toBe("fail");
  });

  it("downgrades a declared delta to a known gap and carries the reason", () => {
    const r = classify("c2", "schedule", "d", [{ field: "box", expected: 1, actual: 2 }], gaps);
    expect(r.outcome).toBe("known-gap");
    expect(r.gapReason).toBe("we decided not to");
  });

  it("does not let a gap declaration turn a pass into a gap", () => {
    // A stale gap must stay detectable; silently absorbing it would hide it.
    expect(classify("c2", "schedule", "d", [], gaps).outcome).toBe("pass");
  });
});

describe("B_Check_Schedule", () => {
  const cases: ScheduleCase[] = read("check-schedule.json");

  it("has all eight published sequences", () => {
    expect(cases).toHaveLength(8);
  });

  for (const c of cases) {
    it(`passes ${c.id}: ${c.grades.join(", ")}`, () => {
      const result = runScheduleCase(c, noGaps);
      expect(result.deltas).toEqual([]);
      expect(result.outcome).toBe("pass");
    });
  }

  it("would fail loudly if the rule table drifted", () => {
    const sabotaged: ScheduleCase = { ...cases[0]!, expect: { box: 99, dueOn: "1999-01-01" } };
    expect(runScheduleCase(sabotaged, noGaps).outcome).toBe("fail");
  });
});

describe("verdict rule", () => {
  const check = (input: string, ref: string, lang: "en" | "zh") => {
    const verse = verses.find((v) => v.reference[lang] === ref)!;
    return checkAnswer(input, verse.text[lang]!, lang, { traditionalVariants: variants });
  };

  it("calls a perfect answer correct", () => {
    const verse = verses.find((v) => v.reference["en"] === "Psalm 23:1")!;
    expect(verdictFor(checkAnswer(verse.text["en"]!, verse.text["en"]!, "en"))).toBe("correct");
  });

  it("calls an empty answer incorrect, not partial", () => {
    expect(verdictFor(check("", "Psalm 23:1", "en"))).toBe("incorrect");
  });

  it("calls one wrong word partial", () => {
    expect(verdictFor(check("The LORD is my shepard; I shall not want.", "Psalm 23:1", "en"))).toBe("partial");
  });

  it("calls a fully traditional answer incorrect even though most characters match", () => {
    const r = check("神愛世人，甚至將他的獨生子賜給他們，叫一切信他的，不致滅亡，反得永生。", "John 3:16", "zh");
    expect(r.wrongScript).toBe(true);
    expect(r.mismatchCount).toBeLessThan(r.expectedCount / 2);
    expect(verdictFor(r)).toBe("incorrect");
  });

  it("does not flag a single substituted character as wrong script", () => {
    expect(check("耶和华是我的牧者，我必不致却乏。", "Psalm 23:1", "zh").wrongScript).toBe(false);
  });

  it("calls the whole verse plus extra words partial, not correct and not incorrect", () => {
    // Ours, not theirs: the rules say nothing about input longer than the verse.
    const r = check("The LORD is my shepherd; I shall not want. and then some more", "Psalm 23:1", "en");
    expect(r.extraCount).toBeGreaterThan(0);
    expect(r.mismatchCount).toBe(0);
    expect(r.missingCount).toBe(0);
    expect(r.correct).toBe(false);
    expect(verdictFor(r)).toBe("partial");
  });
});

describe("B_Check_Answers", () => {
  const cases: AnswerCase[] = read("check-answers.json");
  const declared: DeclaredGap[] = read("gaps.json");
  const gaps = new Map(declared.map((g) => [g.caseId, g.reason]));

  it("has all twenty-one published cases", () => {
    expect(cases).toHaveLength(21);
  });

  for (const c of cases) {
    it(`${c.id}: ${c.reference} ${c.language}: ${c.changed}`, () => {
      const result = runAnswerCase(c, verses, variants, gaps);
      expect(result.outcome).not.toBe("fail");
    });
  }

  it("every declared gap still corresponds to a real failure", () => {
    // A gap for a case that now passes is a claim that has stopped being true,
    // and it makes the honest entries unbelievable.
    for (const gap of declared) {
      const result = runAnswerCase(cases.find((c) => c.id === gap.caseId)!, verses, variants, noGaps);
      expect(result.outcome, `${gap.caseId} is declared but now passes`).toBe("fail");
    }
  });

  it("every declared gap gives a reason, not an excuse", () => {
    for (const gap of declared) {
      expect(gap.reason.length).toBeGreaterThan(80);
      expect(gap.reason).not.toMatch(/^(not implemented|todo|ran out of time)\.?$/i);
    }
  });
});
