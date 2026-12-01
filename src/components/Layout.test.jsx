// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import Layout, { destinationsFor } from "./Layout.jsx";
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

// The shell reads the station list itself now (the switcher), so the hook is
// stubbed with a controllable list instead of hitting Supabase.
vi.mock("../state/useStations", () => ({
  useStations: () => ({
    stations: stationsMock.list,
    loading: false,
    error: "",
    reload: async () => {},
    setStations: () => {},
  }),
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/** The router's current location, captured on every render. */
const lastLocation = { current: null };
function LocationProbe() {
  lastLocation.current = useLocation();
  return null;
}

describe("destinationsFor", () => {
  it("returns owner destinations in proper order: Overview, Shifts, Ground Stock, Credit Customers, and others", () => {
    const { tabs, more } = destinationsFor("owner");

    expect(tabs.map((t) => ({ to: t.to, label: t.label }))).toEqual([
      { to: "/owner", label: "nav.overview" },
      { to: "/owner/shifts", label: "nav.shifts" },
      { to: "/owner/stock", label: "nav.groundStock" },
      { to: "/owner/credit", label: "nav.creditCustomers" },
    ]);

    expect(more.map((t) => ({ to: t.to, label: t.label }))).toEqual([
      { to: "/owner/ledger", label: "nav.dailyLedger" },
      { to: "/owner/setup", label: "nav.pumpsRates" },
      { to: "/owner/staff", label: "nav.staffAccess" },
      { to: "/owner/reports", label: "nav.reports" },
    ]);
  });

  it("returns manager destinations with Shifts, Credit Customers, Ground Stock, Daily Ledger and others", () => {
    const { tabs, more } = destinationsFor("manager");

    expect(tabs.map((t) => ({ to: t.to, label: t.label }))).toEqual([
      { to: "/station", label: "nav.shifts" },
      { to: "/station/credit", label: "nav.creditCustomers" },
      { to: "/station/stock", label: "nav.groundStock" },
      { to: "/station/ledger", label: "nav.dailyLedger" },
    ]);

    expect(more.map((t) => ({ to: t.to, label: t.label }))).toEqual([
      { to: "/station/staff", label: "nav.staffAccess" },
      { to: "/station/reports", label: "nav.reports" },
    ]);
  });

  it("returns attendant destinations with Today, Credit Customers, Ground Stock, History, and Account", () => {
    const { tabs, more } = destinationsFor("attendant");

    expect(tabs.map((t) => ({ to: t.to, label: t.label }))).toEqual([
      { to: "/today", label: "nav.today" },
      { to: "/today/credit", label: "nav.creditCustomers" },
      { to: "/today/stock", label: "nav.groundStock" },
      { to: "/today/history", label: "nav.history" },
    ]);

    expect(more.map((t) => ({ to: t.to, label: t.label }))).toEqual([
      { to: "/today/account", label: "nav.account" },
    ]);
  });

  it("returns empty tabs and more for unknown or admin roles", () => {
    expect(destinationsFor("admin")).toEqual({ tabs: [], more: [] });
    expect(destinationsFor(undefined)).toEqual({ tabs: [], more: [] });
  });
});

describe("Layout bottom navigation and Others sheet", () => {
  let container = null;
  let root = null;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    stationsMock.list = [];
  });

  afterEach(async () => {
    await act(async () => {
      root?.unmount();
    });
    container?.remove();
    container = null;
    root = null;
    auth.profile = null;
    lastLocation.current = null;
  });

  async function renderLayout(profile, route = "/owner") {
    auth.profile = profile;
    await act(async () => {
      root = createRoot(container);
      root.render(
        <MemoryRouter initialEntries={[route]}>
          <LocationProbe />
          <ThemeProvider>
            <LanguageProvider>
              <Layout />
            </LanguageProvider>
          </ThemeProvider>
        </MemoryRouter>
      );
    });
  }

  it("renders owner bottom buttons in proper order and opens Others sheet", async () => {
    await renderLayout({
      uid: "u-owner",
      role: "owner",
      name: "Owner User",
      username: "owner",
    });

    const tabbar = container.querySelector(".tabbar");
    expect(tabbar).toBeTruthy();

    const tabLinks = Array.from(tabbar.querySelectorAll(".tab"));
    expect(tabLinks.length).toBe(5);

    const tabTexts = tabLinks.map((t) => t.textContent.trim());
    expect(tabTexts).toEqual(["Overview", "Shifts", "Stock", "Credit", "Others"]);

    expect(tabLinks.map((t) => t.getAttribute("aria-label"))).toEqual([
      "Overview",
      "Shifts",
      "Ground stock",
      "Credit customers",
      "Others",
    ]);

    // The active destination is marked for assistive tech, and carries the
    // pill treatment behind its glyph.
    expect(tabLinks[0].getAttribute("aria-current")).toBe("page");
    expect(tabLinks[0].querySelector(".tab__glyph")).toBeTruthy();
    expect(tabLinks[4].getAttribute("aria-expanded")).toBe("false");

    // Check that clicking the "Others" tab opens the sheet with overflow destinations
    const othersButton = tabLinks[4];
    await act(async () => {
      othersButton.click();
    });

    const sheet = document.body.querySelector(".sheet");
    expect(sheet).toBeTruthy();
    expect(sheet.querySelector("h2")?.textContent.trim()).toBe("Others");

    const tiles = Array.from(sheet.querySelectorAll(".more-tile"));
    const tileTexts = tiles.map((item) => item.textContent.trim());
    expect(tileTexts).toEqual([
      "Daily ledger",
      "Pumps & rates",
      "Staff & access",
      "Reports",
      "Account",
      "Language",
      "Dark mode",
      "Sign out",
    ]);

    // Destination tiles navigate; preferences tiles act. Both are real
    // controls — links for routes, buttons for sheets and actions.
    expect(tiles[0].tagName).toBe("A");
    expect(tiles[4].tagName).toBe("BUTTON");
    expect(tiles[7].classList).toContain("more-tile--danger");
  });

  it("navigates from a More tile, and the sheet closes behind it", async () => {
    await renderLayout({
      uid: "u-owner",
      role: "owner",
      name: "Owner User",
      username: "owner",
    });

    await act(async () => {
      container.querySelector(".tabbar .tab:last-child").click();
    });
    const ledgerTile = Array.from(document.body.querySelectorAll(".more-tile")).find(
      (tile) => tile.textContent.includes("Daily ledger")
    );
    expect(ledgerTile).toBeTruthy();

    await act(async () => {
      ledgerTile.click();
    });
    expect(lastLocation.current.pathname).toBe("/owner/ledger");

    // The sheet animates out over ~200ms, then leaves the DOM.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 260));
    });
    expect(document.body.querySelector(".sheet")).toBeNull();
  });

  it("swaps the More sheet to the language choices and back", async () => {
    await renderLayout({
      uid: "u-owner",
      role: "owner",
      name: "Owner User",
      username: "owner",
    });

    await act(async () => {
      container.querySelector(".tabbar .tab:last-child").click();
    });
    const languageTile = Array.from(document.body.querySelectorAll(".more-tile")).find(
      (tile) => tile.textContent.trim() === "Language"
    );
    await act(async () => {
      languageTile.click();
    });

    const sheet = document.body.querySelector(".sheet");
    expect(sheet.querySelector("h2").textContent.trim()).toBe("Language");
    const options = Array.from(sheet.querySelectorAll(".lang-options .chip"));
    expect(options.map((o) => o.textContent.trim())).toEqual([
      "English",
      "తెలుగు",
      "हिंदी",
    ]);
    expect(options[0].getAttribute("aria-pressed")).toBe("true");
  });

  it("uses short manager tab labels without losing full accessible names", async () => {
    await renderLayout({
      uid: "u-manager",
      role: "manager",
      name: "Manager User",
      username: "manager",
    });

    const tabbar = container.querySelector(".tabbar");
    expect(tabbar).toBeTruthy();

    const tabLinks = Array.from(tabbar.querySelectorAll(".tab"));
    expect(tabLinks.map((t) => t.textContent.trim())).toEqual([
      "Shifts",
      "Credit",
      "Stock",
      "Ledger",
      "Others",
    ]);
    expect(tabLinks.map((t) => t.getAttribute("aria-label"))).toEqual([
      "Shifts",
      "Credit customers",
      "Ground stock",
      "Daily ledger",
      "Others",
    ]);
  });
});

describe("the station switcher", () => {
  let container = null;
  let root = null;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
  });

  afterEach(async () => {
    await act(async () => {
      root?.unmount();
    });
    container?.remove();
    container = null;
    root = null;
    auth.profile = null;
    lastLocation.current = null;
    stationsMock.list = [];
  });

  async function renderLayout(profile, route) {
    auth.profile = profile;
    await act(async () => {
      root = createRoot(container);
      root.render(
        <MemoryRouter initialEntries={[route]}>
          <LocationProbe />
          <ThemeProvider>
            <LanguageProvider>
              <Layout />
            </LanguageProvider>
          </ThemeProvider>
        </MemoryRouter>
      );
    });
  }

  it("shows the current station as a pill that switches the ?station= filter", async () => {
    stationsMock.list = [
      { id: "s1", name: "Station One" },
      { id: "s2", name: "Station Two" },
    ];
    await renderLayout(
      { uid: "u-owner", role: "owner", name: "Owner User", username: "owner" },
      "/owner/shifts?station=s1"
    );

    const pill = container.querySelector(".appbar__station");
    expect(pill).toBeTruthy();
    expect(pill.textContent).toContain("Station One");

    await act(async () => {
      pill.click();
    });

    const sheet = document.body.querySelector(".sheet");
    expect(sheet.querySelector("h2").textContent.trim()).toBe("Switch station");
    const rows = Array.from(sheet.querySelectorAll(".list-row"));
    expect(rows).toHaveLength(2);
    // The current station is checked, and says so for assistive tech.
    expect(rows[0].getAttribute("aria-current")).toBe("true");
    expect(rows[0].querySelector(".station-sheet__check")).toBeTruthy();
    expect(rows[1].getAttribute("aria-current")).toBeNull();

    await act(async () => {
      rows[1].click();
    });
    expect(lastLocation.current.search).toBe("?station=s2");

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 260));
    });
    expect(document.body.querySelector(".sheet")).toBeNull();
  });

  it("preserves an explicit station across launcher, sidebar, tab and More navigation", async () => {
    stationsMock.list = [
      { id: "s1", name: "Station One" },
      { id: "s&2", name: "Station Two" },
    ];
    await renderLayout(
      { uid: "u-owner", role: "owner", name: "Owner User", username: "owner" },
      "/owner?station=s%262"
    );

    expect(container.querySelector(".buddy-id__name").textContent).toBe("Station Two");
    expect(
      container
        .querySelector('.service-grid a[href^="/owner/stock"]')
        .getAttribute("href")
    ).toBe("/owner/stock?station=s%262");
    expect(
      container.querySelector('.sidebar a[href^="/owner/shifts"]').getAttribute("href")
    ).toBe("/owner/shifts?station=s%262");
    expect(
      container.querySelector('.tabbar a[aria-label="Ground stock"]').getAttribute("href")
    ).toBe("/owner/stock?station=s%262");
    expect(container.querySelector(".tabbar__fab").getAttribute("href")).toBe(
      "/owner/shifts/start?station=s%262"
    );

    await act(async () =>
      container.querySelector('.tabbar button[aria-label="Others"]').click()
    );
    const ledger = [...document.body.querySelectorAll(".more-tile")].find(
      (tile) => tile.textContent.trim() === "Daily ledger"
    );
    expect(ledger.getAttribute("href")).toBe("/owner/ledger?station=s%262");
    await act(async () => ledger.click());
    expect(lastLocation.current.pathname).toBe("/owner/ledger");
    expect(lastLocation.current.search).toBe("?station=s%262");
  });

  it("falls back to the first accessible station without propagating an invalid id", async () => {
    stationsMock.list = [
      { id: "s1", name: "Station One" },
      { id: "s2", name: "Station Two" },
    ];
    await renderLayout(
      { uid: "u-owner", role: "owner", name: "Owner User", username: "owner" },
      "/owner?station=not-permitted"
    );
    expect(container.querySelector(".buddy-id__name").textContent).toBe("Station One");
    expect(container.querySelector(".tabbar__fab").getAttribute("href")).toBe(
      "/owner/shifts/start"
    );
    expect(
      container
        .querySelector('.service-grid a[href^="/owner/stock"]')
        .getAttribute("href")
    ).toBe("/owner/stock");
  });

  it("shows a single-station attendant their station as a plain label, not a control", async () => {
    stationsMock.list = [{ id: "s1", name: "Sri Balaji Fuels" }];
    await renderLayout(
      { uid: "u-att", role: "attendant", name: "Ravi", username: "ravi" },
      "/today"
    );

    const label = container.querySelector(".appbar__station--static");
    expect(label).toBeTruthy();
    expect(label.textContent).toContain("Sri Balaji Fuels");
    // Nothing in the top bar opens a station sheet for an attendant.
    expect(container.querySelector("button.appbar__station")).toBeNull();
  });

  it("greets an owner with one station by name, with no station switcher", async () => {
    stationsMock.list = [{ id: "s1", name: "Station One" }];
    await renderLayout(
      { uid: "u-owner", role: "owner", name: "Owner User", username: "owner" },
      "/owner"
    );
    expect(container.querySelector(".appbar__station")).toBeNull();
    // The compact brand bar retains the account avatar and station name;
    // the personalised greeting now introduces the launcher below it.
    const avatar = container.querySelector(".appbar__avatar");
    expect(avatar).toBeTruthy();
    expect(avatar.textContent).toBe("OU");
    expect(container.querySelector(".appbar__title").getAttribute("aria-label")).toBe(
      "PÉTRAV"
    );
    // The greeting leads with a decorative wave (aria-hidden); the words are
    // what name the user, so they are what is checked.
    expect(container.querySelector(".screen-head h1").textContent).toContain(
      "Hello, Owner!"
    );
    expect(container.querySelector(".appbar__sub").textContent).toBe("Station One");
  });

  it("keeps a centre Start-shift action in the tab bar for every working role", async () => {
    await renderLayout(
      { uid: "u-owner", role: "owner", name: "Owner User", username: "owner" },
      "/owner"
    );
    const fab = container.querySelector(".tabbar__fab");
    expect(fab).toBeTruthy();
    expect(fab.getAttribute("href")).toBe("/owner/shifts/start");
    expect(fab.getAttribute("aria-label")).toBe("Start shift");
    // The five destinations are untouched by the centre button.
    expect(container.querySelectorAll(".tabbar .tab")).toHaveLength(5);
  });
});

describe("the role-home service launcher", () => {
  let container = null;
  let root = null;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    stationsMock.list = [];
  });

  afterEach(async () => {
    await act(async () => {
      root?.unmount();
    });
    container?.remove();
    container = null;
    root = null;
    auth.profile = null;
    lastLocation.current = null;
  });

  async function renderHome(role, route) {
    auth.profile = {
      uid: `u-${role}`,
      role,
      name: `${role} User`,
      username: role,
    };
    await act(async () => {
      root = createRoot(container);
      root.render(
        <MemoryRouter initialEntries={[route]}>
          <LocationProbe />
          <ThemeProvider>
            <LanguageProvider>
              <Routes>
                <Route element={<Layout />}>
                  <Route
                    path={route}
                    element={<div data-testid="home-workspace">Dashboard details</div>}
                  />
                  <Route
                    path="/owner/stock"
                    element={<div data-testid="stock-workspace">Stock workspace</div>}
                  />
                </Route>
              </Routes>
            </LanguageProvider>
          </ThemeProvider>
        </MemoryRouter>
      );
    });
  }

  it.each([
    ["owner", "/owner", "Overview", 9],
    ["manager", "/station", "Shifts", 7],
    ["attendant", "/today", "Today", 6],
  ])(
    "hides the %s dashboard until its home tile is tapped",
    async (role, route, homeLabel, serviceCount) => {
      await renderHome(role, route);

      expect(container.querySelector(".screen-head h1").textContent).toContain(
        `Hello, ${role}!`
      );
      expect(container.querySelector('[data-testid="home-workspace"]')).toBeNull();
      expect(container.querySelectorAll(".service-grid .service-tile")).toHaveLength(
        serviceCount
      );

      const homeTile = Array.from(
        container.querySelectorAll(".service-grid .service-tile")
      ).find(
        (tile) => tile.querySelector(".service-tile__label")?.textContent === homeLabel
      );
      expect(homeTile.tagName).toBe("BUTTON");

      container.querySelector(".main").scrollTop = 180;
      await act(async () => {
        homeTile.click();
      });
      expect(container.querySelector(".service-grid")).toBeNull();
      expect(container.querySelector('[data-testid="home-workspace"]')).toBeTruthy();
      expect(container.querySelector(".main").scrollTop).toBe(0);

      const allServices = Array.from(container.querySelectorAll("button")).find(
        (button) => button.textContent.trim() === "All services"
      );
      expect(allServices).toBeTruthy();
      container.querySelector(".main").scrollTop = 180;
      await act(async () => {
        allServices.click();
      });
      expect(container.querySelector('[data-testid="home-workspace"]')).toBeNull();
      expect(container.querySelector(".service-grid")).toBeTruthy();
      expect(container.querySelector(".main").scrollTop).toBe(0);
    }
  );

  it("opens non-home services on their existing routes", async () => {
    await renderHome("owner", "/owner");
    const stockTile = container.querySelector('.service-grid a[href="/owner/stock"]');
    expect(stockTile).toBeTruthy();

    await act(async () => {
      stockTile.click();
    });
    expect(lastLocation.current.pathname).toBe("/owner/stock");
    expect(container.querySelector('[data-testid="stock-workspace"]')).toBeTruthy();
    expect(container.querySelector(".service-grid")).toBeNull();
  });
});

describe("scroll behaviour between screens", () => {
  let container = null;
  let root = null;

  afterEach(async () => {
    await act(async () => {
      root?.unmount();
    });
    container?.remove();
    container = null;
    root = null;
    auth.profile = null;
  });

  /** The shell with two tall screens routed, so .main really scrolls. */
  async function renderShell(route) {
    const div = document.createElement("div");
    document.body.appendChild(div);
    container = div;
    auth.profile = { uid: "u-owner", role: "owner", name: "Owner", username: "owner" };
    await act(async () => {
      root = createRoot(div);
      root.render(
        <MemoryRouter initialEntries={[route]}>
          <ThemeProvider>
            <LanguageProvider>
              <Routes>
                <Route element={<Layout />}>
                  <Route
                    path="/owner"
                    element={<div style={{ height: 3000 }}>home</div>}
                  />
                  <Route
                    path="/owner/shifts"
                    element={<div style={{ height: 3000 }}>shifts</div>}
                  />
                  <Route
                    path="/owner/stock"
                    element={<div style={{ height: 3000 }}>stock</div>}
                  />
                </Route>
              </Routes>
            </LanguageProvider>
          </ThemeProvider>
        </MemoryRouter>
      );
    });
  }

  function main() {
    return container.querySelector(".main");
  }

  it("starts a forward navigation at the top and restores the position on back", async () => {
    await renderShell("/owner/shifts");
    main().scrollTop = 500;

    const stockTab = Array.from(container.querySelectorAll(".tabbar .tab")).find((tab) =>
      tab.textContent.includes("Stock")
    );
    await act(async () => {
      stockTab.click();
    });
    // Opening another workspace starts it at the top.
    expect(main().scrollTop).toBe(0);

    main().scrollTop = 300;
    const shiftsTab = Array.from(container.querySelectorAll(".tabbar .tab")).find((tab) =>
      tab.textContent.includes("Shifts")
    );
    await act(async () => {
      shiftsTab.click();
    });
    // Coming back returns the list to where it was left.
    expect(main().scrollTop).toBe(500);
  });

  it("does not apply a dashboard's old scroll offset to the service launcher", async () => {
    await renderShell("/owner");
    main().scrollTop = 500;

    const shiftsTab = Array.from(container.querySelectorAll(".tabbar .tab")).find((tab) =>
      tab.textContent.includes("Shifts")
    );
    await act(async () => {
      shiftsTab.click();
    });
    const homeTab = Array.from(container.querySelectorAll(".tabbar .tab")).find((tab) =>
      tab.textContent.includes("Overview")
    );
    await act(async () => {
      homeTab.click();
    });

    expect(container.querySelector(".service-grid")).toBeTruthy();
    expect(main().scrollTop).toBe(0);
  });
});
