/**
 * Thin architectural line drawings for the landing page (D-066). Each one has a short motion that plays once as its
 * card scrolls into view and again on hover (D-067, see `.step-card` in globals.css). The drawings are complete
 * without motion: under reduced motion, or before the script loads, they simply sit still.
 * Schematic illustrations only: not measurements and not product screenshots.
 */

import type { CSSProperties } from "react";

const STROKE = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Per-element start offset inside a card motion (added to the card stagger). */
const at = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/** A phone held up in a room, with the inspector's words leaving it as three arcs. */
export function SpeakArt() {
  return (
    <svg viewBox="0 0 240 160" className="line-art h-40 w-full text-mint" aria-hidden="true">
      <g {...STROKE} strokeWidth="1" className="text-[#2f5751]" stroke="currentColor">
        <path d="M10 140 L230 140 M30 140 L30 30 L210 30 L210 140" />
        <path d="M150 30 L150 70 M150 90 L150 140" />
      </g>
      <g {...STROKE} strokeWidth="1.4">
        <rect x="88" y="44" width="46" height="86" rx="8" />
        <path d="M104 52 h14" />
        <path className="m-arc" style={at(0)} d="M144 72 q10 15 0 30" />
        <path className="m-arc" style={at(150)} d="M156 64 q18 23 0 46" />
        <path className="m-arc" style={at(300)} d="M168 56 q26 31 0 62" />
      </g>
      <circle cx="111" cy="112" r="3" fill="currentColor" />
    </svg>
  );
}

/** The revision cloud, one path per side (top, right, bottom, left) so it can draw itself round the room in order. */
const CLOUD_SIDES = [
  "M118 16 a6 6 0 0 1 12 0 a6 6 0 0 1 12 0 a6 6 0 0 1 12 0 a6 6 0 0 1 12 0 a6 6 0 0 1 12 0 a6 6 0 0 1 12 0 a6 6 0 0 1 12 0 a6 6 0 0 1 12 0",
  "M226 22 a6 6 0 0 1 0 12 a6 6 0 0 1 0 12 a6 6 0 0 1 0 12 a6 6 0 0 1 0 12 a6 6 0 0 1 0 12",
  "M222 92 a6 6 0 0 1 -12 0 a6 6 0 0 1 -12 0 a6 6 0 0 1 -12 0 a6 6 0 0 1 -12 0 a6 6 0 0 1 -12 0 a6 6 0 0 1 -12 0 a6 6 0 0 1 -12 0 a6 6 0 0 1 -12 0",
  "M114 86 a6 6 0 0 1 0 -12 a6 6 0 0 1 0 -12 a6 6 0 0 1 0 -12 a6 6 0 0 1 0 -12 a6 6 0 0 1 0 -12",
];

/** A floor plan with one room selected and a revision cloud around an open finding. */
export function StructureArt() {
  return (
    <svg viewBox="0 0 240 160" className="line-art h-40 w-full text-mint" aria-hidden="true">
      <g {...STROKE} strokeWidth="2" className="text-[#3d6b64]" stroke="currentColor">
        <path d="M20 20 H220 V140 H20 Z" />
        <path d="M120 20 V90 M20 90 H220 M160 90 V140" />
      </g>
      <g {...STROKE} strokeWidth="1.4">
        <path d="M126 26 H214 V84 H126 Z" />
        {CLOUD_SIDES.map((side, i) => (
          <path key={i} className="m-cloud" pathLength={1} style={at(i * 220)} d={side} />
        ))}
        <path d="M136 40 h30 M136 50 h22" />
      </g>
      <path className="m-mark" d="M198 68 l8 -14 l8 14 z" fill="currentColor" />
    </svg>
  );
}

const REPORT_LINES = ["M84 40 h56", "M84 56 h72", "M84 68 h64", "M84 80 h72", "M84 96 h40", "M84 108 h60"];

/** A report sheet with ruled lines and an approval stamp. */
export function ReportArt() {
  return (
    <svg viewBox="0 0 240 160" className="line-art h-40 w-full text-mint" aria-hidden="true">
      <g {...STROKE} strokeWidth="1" className="text-[#2f5751]" stroke="currentColor">
        <path d="M70 18 H170 V148 H70 Z" />
        {REPORT_LINES.map((d, i) => (
          <path key={d} className="m-line" style={at(i * 60)} d={d} />
        ))}
      </g>
      <g {...STROKE} strokeWidth="1.4">
        <path className="m-line" style={at(0)} d="M84 40 h56" />
        <rect x="122" y="112" width="58" height="26" rx="4" transform="rotate(-9 151 125)" />
        <path className="m-check" pathLength={1} d="M132 126 l6 6 l12 -12" transform="rotate(-9 151 125)" />
      </g>
    </svg>
  );
}
