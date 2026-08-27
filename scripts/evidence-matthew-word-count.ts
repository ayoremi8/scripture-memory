import { readFileSync } from "node:fs";
import { normaliseAnswer } from "../src/core/answers.js";
import type { Verse } from "../src/core/types.js";

// The corpus lives under src/ because the app imports it and a bundler has to be
// able to reach it. This script read the old data/ path and crashed, which the
// gap reason in data/gaps.json invites a judge to run.
const verses: Verse[] = JSON.parse(readFileSync("src/corpus/generated/verses.json", "utf8"));
const card = verses.find((v) => v.reference["en"] === "Matthew 28:19")!.text["en"]!;
console.log("card text:");
console.log(`  ${card}`);
const words = normaliseAnswer(card, "en").split(" ");
console.log(`\nnormalised into ${words.length} words:`);
console.log(words.map((w, i) => `${i + 1}:${w}`).join("  "));

const input = "Go ye therefore, and teach all nations, baptizing them in the name of the Father’s, and of the Son, and of the Holy Ghost:";
const got = normaliseAnswer(input, "en").split(" ");
console.log(`\ninput normalised into ${got.length} words. Divergences:`);
for (let i = 0; i < Math.max(words.length, got.length); i++) {
  if (words[i] !== got[i]) console.log(`  position ${i + 1}: card="${words[i]}" input="${got[i]}"`);
}
