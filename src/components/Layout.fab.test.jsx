// @vitest-environment jsdom
/**
 * The tab bar's centre action, pinned: it offers Start shift while the
 * signed-in user has no shift running and Close shift the moment one is —
 * on every screen, since the button lives in the shell — and it is
 * colour-coded to match (green to go, red to stop). Someone else's running
 * shift never flips it, and a backend that cannot answer leaves it on
 * Start, which is where it went before.
 *
 * Kept apart from Layout.test.jsx so the API mock here does not change the
 * ground the other shell tests stand on.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import Layout from "./Layout.jsx";
import { ThemeProvider } from "../state/ThemeContext.jsx";
import { LanguageProvider } from "../state/LanguageContext.jsx";

const auth = vi.hoisted(() => ({ profile: null }));
const stationsMock = vi.hoisted(() => ({ list: [] }));

vi.mock("../state/AuthContext", () => ({
  useAuth: () => ({
    profile: auth.profile,
    loading: false,
    isAdmin: auth.profile?.role === "admin",
    isOwner: auth.profile?.role === "owner",
    isManager: auth.profile?.role === "manager",
    isAttendant: auth.profile?.role === "attendant",
    login: () => {},
    logout: () => {},
  }),
}));

vi.mock("../state/useStations", () => ({
  useStations: () => ({
    stations: stationsMock.list,
    loading: false,
    error: "",
    reload: async () => {},
    setStations: () => {},
  }),
}));

// Only the shift list is answered here; everything else in the API module
// is the real thing, unconfigured and unused on this screen.
vi.mock("../lib/api", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    listShifts: vi.fn().mockResolvedValue([]),
    listCustomers: vi.fn().mockResolvedValue([]),
  };
});

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container = null;
let root = null;

function openShift(id, userId) {
  return {
    id,
    userId,
    employeeName: "Ravi",
    status: "open",
    date: "2026-12-01",
    startTime: "2026-12-01T06:00:00.000Z",
    nozzles: [],
    expenses: [],
  };
}

async function renderShell(role, route) {
  auth.profile = { uid: `u-${role}`, role, name: "Ravi Kumar", username: role };
  await act(async () => {
    root = createRoot(container);
    root.render(
      <MemoryRouter initialEntries={[route]}>
        <ThemeProvider>
          <LanguageProvider>
            <Layout />
          </LanguageProvider>
        </ThemeProvider>
      </MemoryRouter>
    );
  });
  // Let the running-shift lookup settle before reading the bar.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function fab() {
  return container.querySelector(".tabbar__fab");
}

import * as api from "../lib/api";

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  // One station the account may see; the shell scopes everything to it.
  stationsMock.list = [{ id: "s1", name: "Station One" }];
  api.listShifts.mockReset().mockResolvedValue([]);
  api.listCustomers.mockReset().mockResolvedValue([]);
});

afterEach(async () => {
  await act(async () => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
  auth.profile = null;
  stationsMock.list = [];
});

describe("the tab bar's centre action follows the shift's state", () => {
  it("offers Start shift, in green, while nothing is running", async () => {
    await renderShell("attendant", "/today");
    const button = fab();
    expect(button).toBeTruthy();
    expect(button.textContent.trim()).toBe("Start shift");
    expect(button.getAttribute("aria-label")).toBe("Start shift");
    expect(button.getAttribute("href")).toBe("/today/start");
    expect(button.classList.contains("tabbar__fab--go")).toBe(true);
    expect(button.classList.contains("tabbar__fab--stop")).toBe(false);
  });

  it("turns into Close shift, in red, once the attendant's own shift is running", async () => {
    api.listShifts.mockResolvedValue([openShift("sh-1", "u-attendant")]);
    await renderShell("attendant", "/today/credit");

    const button = fab();
    expect(button.textContent.trim()).toBe("Close shift");
    expect(button.getAttribute("aria-label")).toBe("Close shift");
    // Straight to the close screen, not to the running shift first.
    expect(button.getAttribute("href")).toBe("/today/shift/sh-1/close");
    expect(button.classList.contains("tabbar__fab--stop")).toBe(true);
    expect(button.classList.contains("tabbar__fab--go")).toBe(false);
  });

  it("ignores a co-worker's running shift", async () => {
    api.listShifts.mockResolvedValue([openShift("sh-9", "u-someone-else")]);
    await renderShell("attendant", "/today");
    expect(fab().textContent.trim()).toBe("Start shift");
  });

  it("closes the owner's own running shift from the owner's prefix", async () => {
    api.listShifts.mockResolvedValue([
      openShift("sh-2", "u-owner"),
      openShift("sh-3", "u-attendant"),
    ]);
    await renderShell("owner", "/owner/shifts");
    const button = fab();
    expect(button.getAttribute("href")).toBe("/owner/shifts/sh-2/close");
    expect(button.classList.contains("tabbar__fab--stop")).toBe(true);
  });

  it("keeps offering Start when the shift list cannot be read", async () => {
    api.listShifts.mockRejectedValue(new Error("offline"));
    await renderShell("attendant", "/today");
    expect(fab().textContent.trim()).toBe("Start shift");
  });
});
