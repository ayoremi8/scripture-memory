// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { day } from "../core/day.js";
import { App } from "./App.js";

const TODAY = day("2026-09-01");

function setup() {
  render(<App realToday={TODAY} />);
  return userEvent.setup();
}

const dateText = () => document.querySelector("time")!.getAttribute("dateTime");
const heading = () => screen.getByRole("heading", { level: 2 }).textContent;

describe("the review screen", () => {
  it("opens on the first card of the English deck", () => {
    setup();
    expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
    expect(heading()).toBe("Isaiah 40:31");
  });

  it("shows the real day, with no offset badge", () => {
    setup();
    expect(dateText()).toBe(TODAY);
    expect(screen.queryByText(/^\+\d+d$/)).not.toBeInTheDocument();
  });
});

describe("the date control", () => {
  it("advances by an arbitrary number of days from the field", async () => {
    // This is the rule requirement: an arbitrary jump, no code, no system clock.
    const user = setup();
    await user.clear(screen.getByLabelText("Jump"));
    await user.type(screen.getByLabelText("Jump"), "45");
    await user.click(screen.getByRole("button", { name: /Jump 45 days/ }));
    expect(dateText()).toBe("2026-10-16");
    expect(screen.getByText("+45d")).toBeInTheDocument();
  });

  it("advances from the quick buttons", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "+7" }));
    expect(dateText()).toBe("2026-09-08");
  });

  it("goes backwards", async () => {
    const user = setup();
    await user.clear(screen.getByLabelText("Jump"));
    await user.type(screen.getByLabelText("Jump"), "-10");
    await user.click(screen.getByRole("button", { name: /Jump -10 days/ }));
    expect(dateText()).toBe("2026-08-22");
  });

  it("returns to the real day", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "+21" }));
    await user.click(screen.getByRole("button", { name: "today" }));
    expect(dateText()).toBe(TODAY);
  });

  it("says what the jump did, including when it did nothing visible", async () => {
    // Everything starts due, so time passing changes nothing you can see. Saying
    // so is the difference between a quiet control and a broken-looking one.
    const user = setup();
    await user.click(screen.getByRole("button", { name: "+7" }));
    expect(screen.getByText(/7 days later\..*still waiting/)).toBeInTheDocument();
  });

  it("does not move the card, because time is not the next-card button", async () => {
    const user = setup();
    const before = heading();
    await user.click(screen.getByRole("button", { name: "+21" }));
    await user.click(screen.getByRole("button", { name: "+21" }));
    expect(heading()).toBe(before);
  });
});

describe("grading", () => {
  it("moves to the next card once the current one is graded", async () => {
    const user = setup();
    expect(heading()).toBe("Isaiah 40:31");
    await user.click(screen.getByRole("button", { name: "Show me" }));
    await user.click(screen.getByRole("button", { name: /Grade good:/ }));
    expect(heading()).toBe("John 3:16");
  });

  it("grades from the number keys", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Show me" }));
    await user.keyboard("3");
    expect(heading()).toBe("John 3:16");
  });

  it("does not grade while the reviewer is typing a digit into the answer", async () => {
    const user = setup();
    await user.type(screen.getByRole("textbox"), "3");
    expect(heading()).toBe("Isaiah 40:31");
  });

  it("states each grade's consequence from the rule table", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Show me" }));
    expect(screen.getByRole("button", { name: /Grade again:/ })).toHaveTextContent("box 0");
    expect(screen.getByRole("button", { name: /Grade good:/ })).toHaveTextContent("box 1 · 1d");
    expect(screen.getByRole("button", { name: /Grade easy:/ })).toHaveTextContent("box 2 · 3d");
  });

  it("logs the review", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Show me" }));
    await user.click(screen.getByRole("button", { name: /Grade easy:/ }));
    expect(screen.getByText(/1 review logged/)).toBeInTheDocument();
  });
});

// `again` is the only grade that leaves you on the same card. Every test above
// uses good or easy, which is how the screen came to survive one untouched.
describe("again", () => {
  it("keeps the card, because box 0 with a 0-day interval is due the same day", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Show me" }));
    await user.click(screen.getByRole("button", { name: /Grade again:/ }));
    expect(heading()).toBe("Isaiah 40:31");
  });

  it("presents it as a fresh attempt rather than the answered card", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Show me" }));
    expect(screen.queryByRole("button", { name: "Show me" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Grade again:/ }));
    expect(screen.getByRole("button", { name: "Show me" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Grade good:/ })).not.toBeInTheDocument();
  });

  it("clears the typed answer and its feedback", async () => {
    const user = setup();
    await user.type(screen.getByRole("textbox"), "wrong answer");
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(screen.getByText(/words matched/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Grade again:/ }));
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(screen.queryByText(/words matched/)).not.toBeInTheDocument();
  });

  it("still logs every attempt, so the lapses are on the record", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "Show me" }));
    await user.click(screen.getByRole("button", { name: /Grade again:/ }));
    await user.click(screen.getByRole("button", { name: "Show me" }));
    await user.click(screen.getByRole("button", { name: /Grade again:/ }));
    expect(screen.getByText(/2 reviews logged/)).toBeInTheDocument();
    expect(heading()).toBe("Isaiah 40:31");
  });
});

describe("answer checking", () => {
  it("reports partial credit with the position the checker found", async () => {
    // Switching language keeps the queue position, so this is still Isaiah 40:31,
    // in Mandarin. Its first character is changed from 但 to 且.
    const user = setup();
    await user.click(screen.getByRole("button", { name: "中文" }));
    await user.click(screen.getByRole("button", { name: "Type" }));
    await user.type(
      screen.getByRole("textbox"),
      "且那等候耶和华的必重新得力。他们必如鹰展翅上腾；他们奔跑却不困倦，行走却不疲乏。",
    );
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(screen.getByText(/1 wrong at position 1$/)).toBeInTheDocument();
  });

  it("marks a perfect answer correct", async () => {
    const user = setup();
    await user.type(
      screen.getByRole("textbox"),
      "But they that wait upon the LORD shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; and they shall walk, and not faint.",
    );
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(screen.getByText("Correct")).toBeInTheDocument();
  });

  it("calls a fully traditional answer wrong script, not partial", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "中文" }));
    await user.click(screen.getByRole("button", { name: "Type" }));
    await user.type(
      screen.getByRole("textbox"),
      "但那等候耶和華的必重新得力。他們必如鷹展翅上騰；他們奔跑卻不困倦，行走卻不疲乏。",
    );
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(screen.getByText("Wrong script")).toBeInTheDocument();
  });
});

describe("language", () => {
  it("selects one at a time", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "العربية" }));
    const group = screen.getByRole("radiogroup");
    const pressed = within(group)
      .getAllByRole("button")
      .filter((b) => b.getAttribute("aria-pressed") === "true");
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toHaveTextContent("العربية");
  });

  it("swaps the deck rather than filtering one queue", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "العربية" }));
    expect(screen.getByText(/^8 cards/)).toBeInTheDocument();
  });
});

describe("reset", () => {
  const workedSession = async (user: ReturnType<typeof setup>) => {
    await user.click(screen.getByRole("button", { name: "العربية" }));
    await user.click(screen.getByRole("button", { name: "+21" }));
    await user.click(screen.getByRole("button", { name: "Show me" }));
    await user.click(screen.getByRole("button", { name: /Grade easy:/ }));
  };

  it("works on ONE click", async () => {
    // It was window.confirm (always false in a sandbox), then a two-step that
    // silently disarmed. Both looked identical to a dead button.
    const user = setup();
    await workedSession(user);
    expect(dateText()).not.toBe(TODAY);

    await user.click(screen.getByRole("button", { name: "reset" }));
    expect(dateText()).toBe(TODAY);
    expect(screen.queryByText(/^\+\d+d$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/review logged/)).not.toBeInTheDocument();
  });

  it("clears whatever was typed, even when reset lands on the same card", async () => {
    // The input lived in state keyed only on card identity, and reset usually
    // returns you to the very card you were on, so the key never changed and the
    // half-finished answer survived a wipe of everything else.
    const user = setup();
    await user.type(screen.getByRole("textbox"), "half an answer");
    await user.click(screen.getByRole("button", { name: "reset" }));
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  it("clears a submitted result too", async () => {
    const user = setup();
    await user.type(screen.getByRole("textbox"), "wrong answer");
    await user.click(screen.getByRole("button", { name: "Check" }));
    expect(screen.getByText(/words matched/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "reset" }));
    expect(screen.queryByText(/words matched/)).not.toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  it("clears the input on undo as well", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "reset" }));
    await user.type(screen.getByRole("textbox"), "typed after the reset");
    await user.click(screen.getByRole("button", { name: "undo" }));
    expect(screen.getByRole("textbox")).toHaveValue("");
  });

  it("returns to English", async () => {
    const user = setup();
    await workedSession(user);
    await user.click(screen.getByRole("button", { name: "reset" }));
    expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
  });

  it("offers undo, and undo restores the clock, the deck and the log together", async () => {
    const user = setup();
    await workedSession(user);
    const dayBefore = dateText();

    await user.click(screen.getByRole("button", { name: "reset" }));
    await user.click(screen.getByRole("button", { name: "undo" }));

    expect(dateText()).toBe(dayBefore);
    expect(screen.getByText(/1 review logged/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "العربية" })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("persistence", () => {
  it("survives a reload", async () => {
    const user = setup();
    await user.click(screen.getByRole("button", { name: "+7" }));
    await user.click(screen.getByRole("button", { name: "Show me" }));
    await user.click(screen.getByRole("button", { name: /Grade easy:/ }));

    // A real unmount, not an innerHTML wipe: React must let go of the tree, or
    // the old <time> element is still the one the query finds.
    cleanup();
    render(<App realToday={TODAY} />);
    expect(dateText()).toBe("2026-09-08");
    expect(screen.getByText(/1 review logged/)).toBeInTheDocument();
  });
});
