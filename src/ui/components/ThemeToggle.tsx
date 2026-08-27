import { useId } from "react";
import type { Theme } from "../theme.js";

/**
 * Sun and moon as one circle: the rays retract and a masking circle bites out the
 * crescent, so nothing appears or disappears. `cx`, `cy` and `r` are animatable
 * SVG geometry properties, so the morph is CSS with no per-frame JavaScript.
 */

const RAYS = [
  [12, 1.5, 12, 3.6],
  [12, 20.4, 12, 22.5],
  [1.5, 12, 3.6, 12],
  [20.4, 12, 22.5, 12],
  [4.4, 4.4, 5.9, 5.9],
  [18.1, 18.1, 19.6, 19.6],
  [4.4, 19.6, 5.9, 18.1],
  [18.1, 5.9, 19.6, 4.4],
] as const;

export function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const maskId = useId();
  const dark = theme === "dark";

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
      aria-pressed={dark}
      className="theme-toggle -m-2 rounded-full p-2 text-[color:var(--text-secondary)] transition-colors hover:text-[color:var(--text-primary)]"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden style={{ rotate: dark ? "-18deg" : "0deg" }}>
        <mask id={maskId}>
          <rect x="0" y="0" width="24" height="24" fill="white" />
          {/*
            Geometry through `style`, not attributes. A transition only engages
            when the property changes as CSS; mutating the `cx` attribute updates
            the shape but skips interpolation, so the morph snaps.
          */}
          <circle className="bite" r="9" fill="black" style={{ cx: dark ? "17px" : "30px", cy: dark ? "5.5px" : "-2px" }} />
        </mask>

        <circle
          className="disc"
          cx="12"
          cy="12"
          fill="currentColor"
          mask={`url(#${maskId})`}
          style={{ r: dark ? "9px" : "5.2px" }}
        />

        <g
          className="rays"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          style={{ opacity: dark ? 0 : 1, scale: dark ? "0.4" : "1" }}
        >
          {RAYS.map(([x1, y1, x2, y2]) => (
            <line key={`${x1}-${y1}`} x1={x1} y1={y1} x2={x2} y2={y2} />
          ))}
        </g>
      </svg>
    </button>
  );
}
