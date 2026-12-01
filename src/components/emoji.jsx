/**
 * Emoji layer.
 *
 * The app's icons are inline SVG (icons.jsx): crisp, themeable and quiet.
 * Emojis are a different register — warmer and looser — and they are used
 * where a little personality helps: the greeting, the pastel squares of the
 * quick-action tiles, section headings, notices, empty states, status tags,
 * the checkout pill, and the celebration when a shift goes off for review.
 * The two systems live side by side; the tab bar keeps its SVG glyphs so
 * navigation stays legible at 22px.
 *
 * Rules:
 *  - One glyph per idea, chosen once here, so the pump is ⛽ everywhere and
 *    a tile never has to guess. `NAV_EMOJI` maps the navigation label keys
 *    the launcher already uses onto the same set.
 *  - A glyph is decorative unless `label` is given. Screen readers would
 *    otherwise announce "waving hand emoji" in the middle of a heading; with
 *    a label the span becomes role="img" and the meaning is spoken instead.
 *  - Emojis are pictograms, not copy: they read the same in Telugu and
 *    Hindi, so they sit outside the dictionaries — which is also what the
 *    translation test expects, since only translatable strings live there.
 *  - Motion is opt-in through `animate` and every variant is switched off
 *    for people who ask for less movement (see styles/emoji.css).
 */

import { memo } from "react";

/** Semantic name → glyph. Keys are ideas, never screens. */
export const EMOJI = {
  wave: "👋",
  pump: "⛽",
  tank: "🛢️",
  nozzle: "🛢",
  receipt: "🧾",
  clock: "⏱️",
  history: "🕘",
  chart: "📊",
  trend: "📈",
  people: "👥",
  station: "🏪",
  home: "🏠",
  cash: "💰",
  wallet: "👛",
  card: "💳",
  rate: "🏷️",
  calendar: "📅",
  check: "✅",
  warning: "⚠️",
  error: "❌",
  info: "ℹ️",
  party: "🎉",
  sparkles: "✨",
  rocket: "🚀",
  inbox: "📭",
  lock: "🔒",
  key: "🔑",
  sun: "☀️",
  moon: "🌙",
  download: "📥",
  upload: "📤",
  search: "🔍",
  edit: "✏️",
  trash: "🗑️",
  plus: "➕",
  refresh: "🔄",
  back: "↩️",
  bolt: "⚡",
  shield: "🛡️",
  gear: "⚙️",
  alert: "🚨",
  play: "▶️",
  star: "⭐",
  hourglass: "⏳",
  pin: "📍",
  globe: "🌐",
  offline: "📡",
  id: "🪪",
  phone: "📱",
  thumbsUp: "👍",
  handshake: "🤝",
  flag: "🏁",
  save: "💾",
  package: "📦",
};

/**
 * Emoji for a destination label key — the same keys `destinationsFor` and
 * the launcher's tiles carry, so a tile picks its glyph from its label
 * rather than each call site repeating the choice.
 */
export const NAV_EMOJI = {
  "nav.today": "home",
  "nav.overview": "station",
  "nav.shifts": "clock",
  "nav.shift": "clock",
  "nav.history": "history",
  "nav.groundStock": "tank",
  "nav.creditCustomers": "receipt",
  "nav.dailyLedger": "calendar",
  "nav.pumpsRates": "rate",
  "nav.staffAccess": "people",
  "nav.reports": "chart",
  "nav.account": "id",
  "shifts.startShift": "play",
  "shifts.closeShift": "flag",
};

/**
 * Resolve a glyph from either an emoji name ("pump") or a navigation label
 * key ("nav.shifts"). Returns "" when nothing matches, so callers can fall
 * back to their SVG icon without a special case.
 */
export function emojiFor(nameOrKey) {
  if (!nameOrKey) return "";
  if (EMOJI[nameOrKey]) return EMOJI[nameOrKey];
  const mapped = NAV_EMOJI[nameOrKey];
  return mapped ? EMOJI[mapped] || "" : "";
}

/**
 * One emoji, inline.
 *
 * `name` picks from EMOJI; `glyph` passes a literal through for the odd
 * one-off. `size` is sm | md | lg | xl (em-relative so it follows the
 * heading it sits in). `animate` is one of the motion variants defined in
 * styles/emoji.css: wave, pop, float, pop-float, wiggle.
 *
 * Memoized: a quick-action grid or a list of notices renders a dozen of
 * these and none of them need to re-render when a sibling's data changes.
 */
export const Emoji = memo(function Emoji({
  name,
  glyph,
  label,
  animate = "",
  size = "",
  className = "",
  style,
  ...rest
}) {
  const char = glyph || EMOJI[name];
  if (!char) return null;
  const cls = [
    "emoji",
    size ? `emoji--${size}` : "",
    animate ? `emoji--${animate}` : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  const decorative = !label;
  return (
    <span
      className={cls}
      style={style}
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative ? "true" : undefined}
      {...rest}
    >
      {char}
    </span>
  );
});

export default Emoji;
