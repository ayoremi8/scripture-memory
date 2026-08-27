import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/theme.css";
import "./styles/fonts.css";
import { day } from "./core/day.js";
import type { Day } from "./core/types.js";
import { App } from "./ui/App.js";

/** The only place the clock is read. See docs/adr/0001. */
function today(): Day {
  return day(new Date().toISOString().slice(0, 10));
}

const root = document.getElementById("root");
if (root === null) throw new Error("No #root element in index.html");

createRoot(root).render(
  <StrictMode>
    <App realToday={today()} />
  </StrictMode>,
);
