import { memo, useEffect, useMemo, useState } from "react";
import { Emoji } from "./emoji.jsx";
import { usePrefersReducedMotion } from "./motion.jsx";

/**
 * The celebration: one emoji that pops in and keeps a gentle float, and a
 * one-shot burst of confetti around it that falls, spins and fades.
 *
 * Used for the "sent for review" moment after a shift closes — the one
 * place in the app where something is genuinely finished, which is also
 * the only place the motion rules allow a decoration. The burst is pure
 * CSS: each piece gets its drift, delay, fall time, spin and size as
 * custom properties, computed once per mount, so there is no JavaScript
 * running per frame. The burst layer unmounts itself after `duration`,
 * leaving the emoji — nothing loops forever on a screen someone may leave
 * open.
 *
 * Accessibility: the whole thing is aria-hidden unless `label` is given,
 * in which case the emoji carries it as role="img"; the confetti never
 * speaks. Anyone who asked for reduced motion gets the still emoji and no
 * pieces at all.
 *
 * Performance: memoized; the random layout is memoized on `pieces` so a
 * parent re-render does not reshuffle the burst mid-flight.
 */

/** Piece colours, all existing tokens: brand blue, in, out, credit, CNG. */
const TONES = ["accent", "in", "out", "credit", "cng"];

/** Piece silhouettes: a paper strip, a dot, a square. */
const SHAPES = ["strip", "dot", "square"];

function ConfettiPiece({ bit }) {
  const style = {
    "--cx": `${bit.x}px`,
    "--cdelay": `${bit.delay}ms`,
    "--cfall": `${bit.fall}ms`,
    "--cspin": `${bit.spin}deg`,
    "--csize": `${bit.size}px`,
  };
  return (
    <i
      className={`celebrate__piece celebrate__piece--${bit.tone} celebrate__piece--${bit.shape}`}
      style={style}
    />
  );
}

function Celebrate({
  emoji = "party",
  label,
  pieces = 14,
  duration = 1500,
  className = "",
}) {
  const reduced = usePrefersReducedMotion();
  const [bursting, setBursting] = useState(() => pieces > 0);

  const bits = useMemo(
    () =>
      Array.from({ length: pieces }, (_, index) => ({
        id: index,
        x: Math.round((Math.random() * 2 - 1) * 80),
        delay: Math.round(Math.random() * 160),
        fall: 900 + Math.round(Math.random() * 500),
        spin: Math.round((Math.random() * 2 - 1) * 540),
        size: 5 + Math.round(Math.random() * 5),
        tone: TONES[index % TONES.length],
        shape: SHAPES[index % SHAPES.length],
      })),
    [pieces]
  );

  useEffect(() => {
    if (!bursting) return undefined;
    const timer = setTimeout(() => setBursting(false), duration);
    return () => clearTimeout(timer);
  }, [bursting, duration]);

  const showBurst = bursting && !reduced && pieces > 0;

  return (
    <span className={`celebrate${className ? ` ${className}` : ""}`}>
      <Emoji name={emoji} animate={reduced ? "" : "pop-float"} label={label} />
      {showBurst && (
        <span className="celebrate__burst" aria-hidden="true">
          {bits.map((bit) => (
            <ConfettiPiece key={bit.id} bit={bit} />
          ))}
        </span>
      )}
    </span>
  );
}

export default memo(Celebrate);
