// @vitest-environment jsdom
/**
 * The emoji layer, pinned.
 *
 * One glyph per idea, resolvable from either an emoji name or a navigation
 * label key; decorative by default (so a screen reader never lands on
 * "pump emoji" mid-heading) and a labelled image only when asked. Also a
 * source scan in the spirit of translations.test.js: every literal emoji
 * name a component asks for must exist, or a tile would silently render
 * nothing where its glyph should be.
 */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { EMOJI, NAV_EMOJI, Emoji, emojiFor } from "./emoji.jsx";
import { NOTICE_EMOJI } from "./ui.jsx";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, "..");

function render(ui) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  act(() => {
    createRoot(container).render(ui);
  });
  return container;
}

/** Every .jsx/.js file under src except the tests themselves. */
function sourceFiles(dir = SRC, found = []) {
  readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path, found);
    if (
      /\.jsx?$/.test(entry.name) &&
      !entry.name.endsWith(".test.js") &&
      !entry.name.endsWith(".test.jsx")
    )
      found.push(path);
    return undefined;
  });
  return found;
}

/**
 * Every quoted string inside a JSX expression value: {a ? "x" : "y"} → x, y.
 * A ternary's condition compares against literals of its own
 * (`mode === "dip" ? "save" : "package"`), so only the part after the first
 * `?` is read: that is where the emoji names live.
 */
function stringsInside(value) {
  if (value.startsWith("{")) {
    const branches = value.slice(value.indexOf("?") + 1);
    return [...branches.matchAll(/"([\w-]+)"/g)].map((m) => m[1]);
  }
  return [value.slice(1, -1)];
}

/** Every string literal passed as an emoji name anywhere in the interface. */
function requestedNames() {
  const names = new Set();
  // name="x" | name={... "x" ...} — the value part, shared by every prop.
  const prop = (key) => new RegExp(`\\b${key}=("(?:[^"]*)"|\\{[^}]*\\})`, "g");
  sourceFiles().forEach((file) => {
    const source = readFileSync(file, "utf8");
    // Only <Emoji> tags qualify for name= — other elements have name= too.
    for (const tag of source.matchAll(/<Emoji\b[^>]*>/g)) {
      for (const m of tag[0].matchAll(prop("name")))
        stringsInside(m[1]).forEach((n) => names.add(n));
    }
    for (const m of source.matchAll(prop("emoji")))
      stringsInside(m[1]).forEach((n) => names.add(n));
    for (const m of source.matchAll(prop("ctaEmoji")))
      stringsInside(m[1]).forEach((n) => names.add(n));
  });
  return [...names].filter(Boolean).sort();
}

describe("the glyph set", () => {
  it("maps every idea to exactly one non-empty glyph", () => {
    Object.entries(EMOJI).forEach(([name, glyph]) => {
      expect(typeof glyph).toBe("string");
      expect(glyph.trim().length).toBeGreaterThan(0);
      // A glyph, not a word: at least one code point outside ASCII.
      expect([...glyph].some((ch) => ch.codePointAt(0) > 0x7f)).toBe(true);
      expect(name).toMatch(/^[\w]+$/);
    });
  });

  it("gives every navigation label an idea that exists", () => {
    Object.values(NAV_EMOJI).forEach((idea) => {
      expect(EMOJI[idea]).toBeTruthy();
    });
    Object.keys(NAV_EMOJI).forEach((key) => {
      expect(key).toMatch(/^nav\.|^shifts\./);
    });
  });

  it("gives every notice kind an idea that exists", () => {
    Object.values(NOTICE_EMOJI).forEach((idea) => {
      expect(EMOJI[idea]).toBeTruthy();
    });
  });
});

describe("emojiFor", () => {
  it("resolves an emoji name", () => {
    expect(emojiFor("pump")).toBe(EMOJI.pump);
  });

  it("resolves a navigation label key through NAV_EMOJI", () => {
    expect(emojiFor("nav.shifts")).toBe(EMOJI.clock);
    expect(emojiFor("nav.groundStock")).toBe(EMOJI.tank);
  });

  it("returns an empty string for anything unknown, so callers can fall back to an icon", () => {
    expect(emojiFor("nope")).toBe("");
    expect(emojiFor("nav.unknown")).toBe("");
    expect(emojiFor("")).toBe("");
    expect(emojiFor(undefined)).toBe("");
  });
});

describe("Emoji", () => {
  it("renders the glyph as a decorative span hidden from assistive tech", () => {
    const container = render(<Emoji name="wave" />);
    const span = container.querySelector("span.emoji");
    expect(span).toBeTruthy();
    expect(span.textContent).toBe(EMOJI.wave);
    expect(span.getAttribute("aria-hidden")).toBe("true");
    expect(span.getAttribute("role")).toBeNull();
    expect(span.getAttribute("aria-label")).toBeNull();
  });

  it("becomes a labelled image when a label is given, and is no longer hidden", () => {
    const container = render(<Emoji name="party" label="Sent" />);
    const span = container.querySelector("span.emoji");
    expect(span.getAttribute("role")).toBe("img");
    expect(span.getAttribute("aria-label")).toBe("Sent");
    expect(span.getAttribute("aria-hidden")).toBeNull();
  });

  it("carries its size, animation and extra class on the one span", () => {
    const container = render(
      <Emoji name="pump" size="lg" animate="pop" className="lead" />
    );
    const span = container.querySelector("span.emoji");
    expect(span.classList.contains("emoji--lg")).toBe(true);
    expect(span.classList.contains("emoji--pop")).toBe(true);
    expect(span.classList.contains("lead")).toBe(true);
  });

  it("renders nothing for an unknown name rather than an empty badge", () => {
    const container = render(
      <>
        <Emoji name="not-a-glyph" />
        <Emoji />
      </>
    );
    expect(container.querySelector("span")).toBeNull();
  });

  it("lets a literal glyph through for a one-off", () => {
    const container = render(<Emoji glyph="🧪" />);
    expect(container.querySelector("span.emoji").textContent).toBe("🧪");
  });
});

describe("every emoji the interface asks for exists", () => {
  it("resolves every literal name passed as name=, emoji= or ctaEmoji=", () => {
    const unknown = requestedNames().filter((name) => !EMOJI[name]);
    expect(unknown).toEqual([]);
  });

  it("found some, so the scan is actually looking", () => {
    expect(requestedNames().length).toBeGreaterThan(10);
  });
});
