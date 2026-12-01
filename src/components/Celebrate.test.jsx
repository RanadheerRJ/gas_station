// @vitest-environment jsdom
/**
 * Celebrate, pinned.
 *
 * The one flourish in the app: an emoji that pops in, a burst of confetti
 * that plays once and leaves, nothing that loops forever, and nothing at
 * all for someone who asked for reduced motion.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRoot } from "react-dom/client";
import { act } from "react";
import Celebrate from "./Celebrate.jsx";
import { EMOJI } from "./emoji.jsx";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container = null;
let root = null;

function render(ui) {
  act(() => {
    root = createRoot(container);
    root.render(ui);
  });
}

/** A matchMedia that reports the given reduced-motion preference. */
function stubReducedMotion(matches) {
  window.matchMedia = vi.fn().mockReturnValue({
    matches,
    addEventListener: () => {},
    removeEventListener: () => {},
  });
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  vi.useFakeTimers();
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
  vi.useRealTimers();
  delete window.matchMedia;
});

describe("Celebrate", () => {
  it("shows the emoji and a burst of pieces around it", () => {
    render(<Celebrate />);
    const root_ = container.querySelector(".celebrate");
    expect(root_).toBeTruthy();
    expect(root_.querySelector(".emoji").textContent).toBe(EMOJI.party);
    // The emoji is decorative unless labelled: hidden, not an image.
    expect(root_.querySelector(".emoji").getAttribute("aria-hidden")).toBe("true");
    const pieces = container.querySelectorAll(".celebrate__piece");
    expect(pieces).toHaveLength(14);
    // Every piece carries its own drift and timing as custom properties.
    pieces.forEach((piece) => {
      expect(piece.style.getPropertyValue("--cx")).toMatch(/^-?\d+px$/);
      expect(piece.style.getPropertyValue("--cfall")).toMatch(/^\d+ms$/);
      expect(piece.style.getPropertyValue("--cspin")).toMatch(/^-?\d+deg$/);
    });
    // The burst itself never speaks.
    expect(container.querySelector(".celebrate__burst").getAttribute("aria-hidden")).toBe(
      "true"
    );
  });

  it("takes a different emoji and a label, and then is a labelled image", () => {
    render(<Celebrate emoji="rocket" label="Sent" />);
    const emoji = container.querySelector(".celebrate .emoji");
    expect(emoji.textContent).toBe(EMOJI.rocket);
    expect(emoji.getAttribute("role")).toBe("img");
    expect(emoji.getAttribute("aria-label")).toBe("Sent");
    expect(emoji.getAttribute("aria-hidden")).toBeNull();
  });

  it("clears the burst once it has fallen, and keeps the emoji", () => {
    render(<Celebrate duration={1500} />);
    expect(container.querySelectorAll(".celebrate__piece")).toHaveLength(14);
    act(() => {
      vi.advanceTimersByTime(1600);
    });
    expect(container.querySelector(".celebrate__burst")).toBeNull();
    expect(container.querySelectorAll(".celebrate__piece")).toHaveLength(0);
    expect(container.querySelector(".celebrate .emoji")).toBeTruthy();
  });

  it("renders no pieces at all for someone who asked for reduced motion", () => {
    stubReducedMotion(true);
    render(<Celebrate />);
    expect(container.querySelector(".celebrate .emoji")).toBeTruthy();
    expect(container.querySelector(".celebrate__burst")).toBeNull();
    expect(container.querySelectorAll(".celebrate__piece")).toHaveLength(0);
    // Still, not bobbing: the float variant is withheld too.
    expect(
      container.querySelector(".celebrate .emoji").classList.contains("emoji--pop-float")
    ).toBe(false);
  });

  it("renders nothing to burst when asked for zero pieces", () => {
    render(<Celebrate pieces={0} />);
    expect(container.querySelector(".celebrate .emoji")).toBeTruthy();
    expect(container.querySelector(".celebrate__burst")).toBeNull();
  });
});
