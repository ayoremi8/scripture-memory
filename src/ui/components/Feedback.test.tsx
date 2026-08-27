// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { checkAnswer } from "../../core/answers.js";
import { Feedback } from "./Feedback.js";

const KJV_ISAIAH =
  "But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.";
const NIV_ISAIAH =
  "but those who hope in the Lord will renew their strength. They will soar on wings like eagles; they will run and not grow weary, they will walk and not be faint.";

function show(input: string, card = KJV_ISAIAH, language: "en" | "zh" = "en") {
  render(<Feedback result={checkAnswer(input, card, language)} cardText={card} language={language} />);
}

describe("summary line", () => {
  it("counts matched units as expected minus wrong minus missing", () => {
    show(NIV_ISAIAH);
    expect(screen.getByText("7 of 33 words matched")).toBeInTheDocument();
  });

  it("says Correct and nothing else when the answer is perfect", () => {
    show(KJV_ISAIAH);
    expect(screen.getByText("Correct")).toBeInTheDocument();
    expect(screen.queryByText(/wrong at/)).not.toBeInTheDocument();
  });
});

describe("position reporting", () => {
  it("names the position when a single word is wrong", () => {
    show("But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not FAINTED.");
    expect(screen.getByText(/1 wrong at position 33/)).toBeInTheDocument();
  });

  it("stops enumerating once the list would be noise", () => {
    // 25 comma-separated numbers is not feedback, it is a wall. Past a handful,
    // the count and where the trouble starts are the only actionable parts.
    show(NIV_ISAIAH);
    const line = screen.getByText(/25 wrong/);
    expect(line.textContent).toMatch(/25 wrong, from position 2/);
    expect(line.textContent).not.toMatch(/2, 3, 4, 5, 8, 13/);
  });

  it("still reports the missing tail alongside a capped list", () => {
    show(NIV_ISAIAH);
    expect(screen.getByText(/1 missing from position 33/)).toBeInTheDocument();
  });
});
