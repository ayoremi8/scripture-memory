import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCsv, parseCsvRecords } from "./csv.js";

describe("parseCsv", () => {
  it("reads a plain grid", () => {
    expect(parseCsv("a,b\n1,2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("keeps commas inside quoted fields", () => {
    // The reason this parser exists. A regex split tears the supplied file apart.
    expect(parseCsv('a,b\n"one, two",three')).toEqual([
      ["a", "b"],
      ["one, two", "three"],
    ]);
  });

  it("keeps the Arabic comma U+060C, which is not a delimiter", () => {
    expect(parseCsv("text\nكل، من")[1]).toEqual(["كل، من"]);
  });

  it("unescapes doubled quotes", () => {
    expect(parseCsv('a\n"he said ""hi"""')[1]).toEqual(['he said "hi"']);
  });

  it("keeps newlines inside quoted fields", () => {
    expect(parseCsv('a,b\n"line one\nline two",x')[1]).toEqual(["line one\nline two", "x"]);
  });

  it("normalises CRLF", () => {
    expect(parseCsv("a,b\r\n1,2")).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("strips a UTF-8 BOM so the first header is not mangled", () => {
    expect(parseCsv("﻿card_id,text\n1,x")[0]).toEqual(["card_id", "text"]);
  });

  it("drops blank lines rather than emitting empty rows", () => {
    expect(parseCsv("a\n\n1\n\n")).toEqual([["a"], ["1"]]);
  });

  it("keeps empty fields inside a row", () => {
    expect(parseCsv("a,b,c\n1,,3")[1]).toEqual(["1", "", "3"]);
  });

  it("returns nothing for empty input", () => {
    expect(parseCsv("")).toEqual([]);
  });

  it("handles a file with no trailing newline", () => {
    expect(parseCsv("a,b\n1,2")).toHaveLength(2);
  });
});

describe("parseCsvRecords", () => {
  it("keys cells by trimmed header name", () => {
    expect(parseCsvRecords("a , b\n1,2")).toEqual([{ a: "1", b: "2" }]);
  });

  it("fills missing trailing cells with empty strings rather than undefined", () => {
    expect(parseCsvRecords("a,b,c\n1,2")).toEqual([{ a: "1", b: "2", c: "" }]);
  });

  it("refuses a file with no header", () => {
    expect(() => parseCsvRecords("")).toThrow(/header/);
  });
});

describe("the organisers' own file", () => {
  const dir = resolve(import.meta.dirname, "../../data");
  const name = readdirSync(dir).find((f) => f.includes("B_Cards") && f.endsWith(".csv"));
  const rows = parseCsvRecords(readFileSync(resolve(dir, name!), "utf8"));

  it("parses to 32 cards", () => {
    expect(rows).toHaveLength(32);
  });

  it("has the expected columns", () => {
    expect(Object.keys(rows[0]!)).toEqual(["card_id", "reference", "language", "direction", "text"]);
  });

  it("never leaks a delimiter into a text field", () => {
    // If quoting were mishandled, verse text would be truncated at the first comma.
    for (const row of rows) {
      expect(row["text"]).not.toBe("");
      expect(row["language"]).toMatch(/^(en|zh|ar|hi)$/);
      expect(row["direction"]).toMatch(/^(ltr|rtl)$/);
    }
  });

  it("keeps the full John 3:16 English text, commas and all", () => {
    const john = rows.find((r) => r["card_id"] === "John_3-16_en")!;
    expect(john["text"]).toMatch(/^For God so loved the world, /);
    expect(john["text"]).toMatch(/everlasting life\.$/);
  });
});
