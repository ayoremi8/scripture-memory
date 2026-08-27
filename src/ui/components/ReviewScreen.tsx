import { useState } from "react";
import { checkAnswer, type AnswerResult } from "../../core/answers.js";
import { LANGUAGE_META, type CardState, type Day, type Grade, type Verse } from "../../core/types.js";
import { Feedback } from "./Feedback.js";
import { AnswerInput } from "./AnswerInput.js";
import { GradeButtons } from "./GradeButtons.js";

export function ReviewScreen({
  card,
  verse,
  today,
  variants,
  onGrade,
}: {
  card: CardState;
  verse: Verse;
  today: Day;
  variants: ReadonlyMap<string, string>;
  onGrade: (grade: Grade, result: AnswerResult | null, mode: "type" | "tap") => void;
}) {
  const meta = LANGUAGE_META[card.language];
  const cardText = verse.text[card.language] ?? "";
  const [typed, setTyped] = useState("");
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [mode, setMode] = useState<"type" | "tap">(card.language === "en" ? "type" : "tap");

  const key = `${card.verseId}:${card.language}`;
  // No effect resets this state. The parent remounts instead, which clears every
  // field at once and cannot forget one; an effect keyed on the card missed reset
  // and `again`, both of which land you back on the same card.

  const submit = () => setResult(checkAnswer(typed, cardText, card.language, { traditionalVariants: variants }));
  const done = result !== null || revealed;

  return (
    <div className="space-y-9">
      <header className="flex items-baseline justify-between gap-4">
        <h2 className="text-[length:var(--text-xl)] font-medium tracking-tight">{card.reference}</h2>
        <p className="text-[length:var(--text-2xs)] uppercase tracking-[0.14em] text-[color:var(--text-secondary)]">
          {meta.englishName}
          <span className="mx-2 opacity-30">/</span>
          box {card.box}
        </p>
      </header>

      <AnswerInput
        key={key}
        cardText={cardText}
        language={card.language}
        cardKey={key}
        value={typed}
        onChange={setTyped}
        disabled={done}
        onSubmit={submit}
        onModeChange={setMode}
      />

      {result !== null ? (
        <div key="feedback" className="rise-in">
          <Feedback result={result} cardText={cardText} language={card.language} />
        </div>
      ) : revealed ? (
        <p lang={meta.bcp47} dir={meta.direction} className="scripture fade-in text-[length:var(--text-lg)]">
          {cardText}
        </p>
      ) : null}

      {!done ? (
        <div className="flex items-center gap-3 text-[length:var(--text-xs)]">
          <button
            type="button"
            onClick={submit}
            disabled={typed.trim() === ""}
            className="rounded-lg bg-[color:var(--color-accent-500)] px-4 py-2 text-white transition-opacity hover:opacity-90 disabled:opacity-30"
          >
            Check
          </button>
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="px-2 py-2 text-[color:var(--text-secondary)] transition-colors hover:text-[color:var(--text-primary)]"
          >
            Show me
          </button>
        </div>
      ) : (
        <GradeButtons card={card} today={today} onGrade={(grade) => onGrade(grade, result, mode)} />
      )}
    </div>
  );
}
