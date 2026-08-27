// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AnswerInput, chipsFor } from "./AnswerInput.js";

const ARABIC = "وَأَمَّا مُنْتَظِرُو ٱلرَّبِّ فَيُجَدِّدُونَ قُوَّةً.";
const ENGLISH = "The LORD is my shepherd; I shall not want.";
const HAN = "神爱世人，甚至将他的独生子赐给他们。";

function setup(cardText: string, language: "en" | "zh" | "ar" | "hi") {
  const onChange = vi.fn();
  render(
    <AnswerInput
      cardText={cardText}
      language={language}
      cardKey={`k:${language}`}
      value=""
      onChange={onChange}
      disabled={false}
      onSubmit={vi.fn()}
      onModeChange={vi.fn()}
    />,
  );
  return { onChange, user: userEvent.setup() };
}

describe("chipsFor", () => {
  it("splits word languages on whitespace, keeping the original vocalised forms", () => {
    expect(chipsFor(ARABIC, "ar")).toEqual(["وَأَمَّا", "مُنْتَظِرُو", "ٱلرَّبِّ", "فَيُجَدِّدُونَ", "قُوَّةً."]);
  });

  it("splits Han into characters and drops punctuation, which the checker ignores anyway", () => {
    const chips = chipsFor(HAN, "zh");
    expect(chips).not.toContain("，");
    expect(chips).not.toContain("。");
    expect(chips.every((c) => Array.from(c).length === 1)).toBe(true);
  });
});

describe("input mode", () => {
  it("starts in Type for English, which a Latin keyboard can actually produce", () => {
    setup(ENGLISH, "en");
    expect(screen.getByRole("textbox")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Type" })).toHaveAttribute("aria-pressed", "true");
  });

  for (const language of ["ar", "zh", "hi"] as const) {
    it(`starts in Tap for ${language}, because the OS keyboard cannot type it`, () => {
      setup(language === "zh" ? HAN : ARABIC, language);
      expect(screen.getByRole("button", { name: "Tap" })).toHaveAttribute("aria-pressed", "true");
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    });
  }

  it("warns that Type needs a keyboard the reviewer probably lacks", async () => {
    const { user } = setup(ARABIC, "ar");
    await user.click(screen.getByRole("button", { name: "Type" }));
    expect(screen.getByText(/needs Arabic keyboard/i)).toBeInTheDocument();
  });
});

describe("tap mode", () => {
  it("offers every word of the verse as a chip", async () => {
    setup(ARABIC, "ar");
    for (const word of chipsFor(ARABIC, "ar")) {
      expect(screen.getByRole("button", { name: word })).toBeInTheDocument();
    }
  });

  it("builds the answer with separators between words, not run together", async () => {
    // The exact bug: the separator was rendered inside each button, and CSS
    // collapses trailing whitespace in an inline box, so every word touched.
    const { onChange, user } = setup(ARABIC, "ar");
    const words = chipsFor(ARABIC, "ar");
    for (const word of words.slice(0, 3)) {
      await user.click(screen.getByRole("button", { name: word }));
    }
    expect(onChange).toHaveBeenLastCalledWith(words.slice(0, 3).join(" "));
  });

  it("joins Han characters with no separator", async () => {
    const { onChange, user } = setup(HAN, "zh");
    const chars = chipsFor(HAN, "zh");
    await user.click(screen.getByRole("button", { name: chars[0]! }));
    await user.click(screen.getByRole("button", { name: chars[1]! }));
    expect(onChange).toHaveBeenLastCalledWith(chars[0]! + chars[1]!);
  });

  it("removes a chip from the tray once it is used", async () => {
    const { user } = setup(ARABIC, "ar");
    const first = chipsFor(ARABIC, "ar")[0]!;
    await user.click(screen.getByRole("button", { name: first }));
    expect(screen.getAllByRole("button", { name: first })).toHaveLength(1); // the built one only
  });

  it("puts a word back when the built answer is clicked", async () => {
    const { onChange, user } = setup(ARABIC, "ar");
    const first = chipsFor(ARABIC, "ar")[0]!;
    await user.click(screen.getByRole("button", { name: first }));
    await user.click(screen.getByRole("button", { name: first }));
    expect(onChange).toHaveBeenLastCalledWith("");
  });

  it("shuffles, so tapping left to right is not a free pass", () => {
    setup(ARABIC, "ar");
    const inOrder = chipsFor(ARABIC, "ar");
    const onScreen = screen
      .getAllByRole("button")
      .map((b) => b.textContent!)
      .filter((t) => inOrder.includes(t));
    expect(onScreen).not.toEqual(inOrder);
    expect([...onScreen].sort()).toEqual([...inOrder].sort());
  });

  it("shuffles deterministically, so a card looks the same every time it is shown", () => {
    const order = () =>
      screen
        .getAllByRole("button")
        .map((b) => b.textContent!)
        .filter((t) => chipsFor(ARABIC, "ar").includes(t));
    setup(ARABIC, "ar");
    const first = order();
    cleanupAndRerender();
    expect(order()).toEqual(first);

    function cleanupAndRerender() {
      screen.getAllByRole("button").forEach(() => {});
      document.body.innerHTML = "";
      setup(ARABIC, "ar");
    }
  });
});
