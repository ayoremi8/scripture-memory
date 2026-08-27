/**
 * B_Cards.csv -> data/verses.json
 *
 * The organisers' CSV is never edited. Every correction happens here, is named,
 * and is reported on stdout, so a change to the data is a thing you can see in a
 * diff rather than a thing that happened to a spreadsheet once.
 */

import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import * as OpenCC from "opencc-js";
import { parseCsvRecords } from "../src/corpus/csv.js";
import { LANGUAGES, type LanguageCode, type Verse } from "../src/core/types.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = resolve(root, "data");
// Inputs live in data/ and are never edited. Outputs live in src/, because the
// application imports them and a bundler has to be able to reach them.
const outDir = resolve(root, "src/corpus/generated");

const csvName = readdirSync(dataDir).find((f) => f.includes("B_Cards") && f.endsWith(".csv"));
if (csvName === undefined) throw new Error("No B_Cards CSV found in data/");

const records = parseCsvRecords(readFileSync(resolve(dataDir, csvName), "utf8"));
const notes: string[] = [];

const byVerse = new Map<string, { reference: Record<string, string>; text: Record<string, string> }>();

for (const r of records) {
  const language = r["language"] as LanguageCode;
  if (!LANGUAGES.includes(language)) throw new Error(`Unknown language: ${r["language"]}`);

  const reference = r["reference"]!.trim();
  const id = reference.toLowerCase().replace(/[\s:]+/g, "-");

  // The only transform applied to verse text. The supplied Arabic stores combining
  // marks in non-canonical order (shadda before fatha), which renders identically
  // and compares unequal. NFC settles the order once, at the boundary.
  const raw = r["text"]!;
  const text = raw.normalize("NFC");
  if (text !== raw) notes.push(`NFC reordered combining marks: ${r["card_id"]}`);

  // The `direction` column is checked, not trusted, and not carried forward:
  // direction is a property of the script, and LANGUAGE_META already owns it.
  const expected = language === "ar" ? "rtl" : "ltr";
  if (r["direction"] !== expected) {
    throw new Error(`${r["card_id"]}: direction is ${r["direction"]}, expected ${expected}`);
  }

  const entry = byVerse.get(id) ?? { reference: {}, text: {} };
  if (entry.text[language] !== undefined) throw new Error(`Duplicate card: ${r["card_id"]}`);
  entry.reference[language] = reference;
  entry.text[language] = text;
  byVerse.set(id, entry);
}

const verses: Verse[] = [...byVerse.entries()]
  .map(([id, v]) => ({ id, reference: v.reference, text: v.text }))
  .sort((a, b) => (a.reference["en"] ?? a.id).localeCompare(b.reference["en"] ?? b.id, "en"));

for (const verse of verses) {
  const missing = LANGUAGES.filter((l) => verse.text[l] === undefined);
  if (missing.length > 0) notes.push(`${verse.id} is missing ${missing.join(", ")}`);
}

writeFileSync(resolve(outDir, "verses.json"), `${JSON.stringify(verses, null, 2)}\n`, "utf8");

/**
 * Traditional-to-simplified variants, for exactly the characters in this corpus.
 *
 * The rules require traditional input against a simplified card to be judged
 * incorrect rather than partially credited, which means the checker has to
 * recognise a variant rather than just a difference. Because the corpus is fixed,
 * the whole table can be computed here, at build time: opencc stays a
 * devDependency and the browser ships a few dozen character pairs.
 */
const toTraditional = OpenCC.Converter({ from: "cn", to: "tw" });
const variants: Record<string, string> = {};
for (const verse of verses) {
  const simplified = verse.text["zh"];
  if (simplified === undefined) continue;
  const traditional = toTraditional(simplified);
  for (let i = 0; i < simplified.length; i++) {
    const s = simplified[i]!;
    const t = traditional[i]!;
    if (s !== t) variants[t] = s;
  }
}
writeFileSync(resolve(outDir, "zh-variants.json"), `${JSON.stringify(variants, null, 2)}\n`, "utf8");
console.log(`${Object.keys(variants).length} traditional/simplified variant pairs -> src/corpus/generated/zh-variants.json`);

console.log(`${records.length} cards -> ${verses.length} verses x ${LANGUAGES.length} languages`);
for (const note of notes) console.log(`  ${note}`);
console.log("Written to src/corpus/generated/verses.json");
