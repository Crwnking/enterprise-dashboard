/** Home while a day is loading, rows that slide, the status bar and movement. The server's answers are made up and can be held back. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { money } from "../lib/format";

const server = vi.hoisted(() => ({ asked: [] as (string | undefined)[], hold: null as Promise<void> | null, extra: 0, took: {} as Record<string, number>, down: false,
  /** That day's answer is lost once. */ lost: null as string | null, saved: null as unknown }));
vi.mock("../lib/home", async (real) => {
  const home = await real<typeof import("../lib/home")>(), { sampleHome } = await import("../lib/demo/home"), { LoadError } = await import("../lib/load");
  return { ...home, loadHome: async (day?: string) => {
    server.asked.push(day);
    if (server.saved && !day) return server.saved as Awaited<ReturnType<typeof home.loadHome>>;
    const data = sampleHome(day ?? home.londonToday());
    for (const d of data.week_days) if (d.sales && d.day in server.took) d.sales.all = server.took[d.day]!;
    if (data.day in server.took) data.today.all.sales_pence = server.took[data.day]!;
    // takings that go up while the page is open
    if (!day) data.week_days.find((d) => d.day === data.day)!.sales!.all += server.extra;
    await server.hold;
    const lost = !!day && server.lost === day;
    if (lost) server.lost = null;
    if (server.down || lost) throw new LoadError("no internet", false);
    return { data, source: "live" as const, fetchedAt: new Date().toISOString() };
  } };
});
import { App } from "../App";
import { sampleHome } from "../lib/demo/home";

const open = (path = "/") => { window.history.pushState({}, "", path); render(<App />); return within(screen.getByRole("main")); };
const settle = () => act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); });
const days = () => within(screen.getByRole("group", { name: /^Sales each day/ })).getAllByRole("button");
const chosen = () => days().filter((d) => d.getAttribute("aria-pressed") === "true").map((d) => d.getAttribute("aria-label")!.slice(0, 10));
const minutes = async (n: number) => { for (let i = 0; i < n; i++) { act(() => void vi.advanceTimersByTime(60_000)); await settle(); } };
function gate() { let release = () => {}; const wait = new Promise<void>((r) => { release = r; }); return { wait, release }; }

beforeEach(() => {
  Object.assign(server, { asked: [], hold: null, extra: 0, took: {}, down: false, lost: null, saved: null });
  localStorage.setItem("enterprise-dashboard.prefs", JSON.stringify({ motion: "off" })); // so figures don't count up while they are read
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(new Date("2026-12-23T15:00:00Z")); // a Wednesday
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); window.history.pushState({}, "", "/"); });

describe("pressing a day's bar", () => {
  it("keeps the chart and the keyboard's place, moves the highlight at once, and never shows another day's figures", async () => {
    const main = open();
    await settle();
    const tuesday = days()[1]!, todays = money(sampleHome("2026-12-23").today.all.sales_pence);
    const held = gate();
    server.hold = held.wait;
    tuesday.focus();
    fireEvent.click(tuesday);
    await settle();
    expect(chosen()).toEqual(["Tue 22 Dec"]);
    expect(days()[1]).toBe(tuesday);
    expect(document.activeElement).toBe(tuesday);
    const today = main.getByRole("region", { name: "Sales on Tue 22 Dec" });
    expect(today.querySelector(".skeleton")).toBeTruthy();
    expect(today.textContent).not.toContain("£");
    expect(main.getByRole("region", { name: "Week to Tue 22 Dec" }).querySelector(".figure")).toBeNull();
    expect(days()[2]!.getAttribute("aria-label")).toContain(todays); // Wednesday's bar is still Wednesday's
    await act(async () => held.release());
    await settle();
    expect(main.getByRole("region", { name: "Sales on Tue 22 Dec" }).textContent).toContain(money(sampleHome("2026-12-22").today.all.sales_pence));
    expect(days()[1]).toBe(tuesday);
    expect(document.activeElement).toBe(tuesday);
  });

  it("shows no figures for another week until they arrive", async () => {
    const main = open();
    await settle();
    const first = days()[0]!, held = gate();
    server.hold = held.wait;
    fireEvent.change(main.getByLabelText("Pick a day"), { target: { value: "2026-12-09" } });
    await settle();
    expect(chosen()).toEqual(["Wed 9 Dec:"]);
    expect(main.getByRole("region", { name: "Week to Wed 9 Dec" }).textContent).not.toContain("£");
    expect(days().map((d) => d.getAttribute("aria-label")).join()).not.toContain("£");
    await act(async () => held.release());
    await settle();
    expect(days()[0]!.getAttribute("aria-label")).toContain(money(sampleHome("2026-12-09").week_days[0]!.sales!.all));
    expect(days()[0]).toBe(first); // the same bars change height, they aren't new ones
  });
});

describe("today's bar while an older day is open", () => {
  it("keeps up each minute, with one extra request", async () => {
    open();
    await settle();
    fireEvent.click(days()[1]!);
    await settle();
    server.asked = [];
    server.extra = 5_000;
    await minutes(3);
    expect(days()[2]!.getAttribute("aria-label")).toContain(money(sampleHome("2026-12-23").today.all.sales_pence + 5_000));
    expect(server.asked.filter((d) => d === "2026-12-22")).toHaveLength(3);
    expect(server.asked.filter((d) => d === undefined)).toHaveLength(3);
  });

  it("asks for nothing extra while today is the day shown", async () => {
    open();
    await settle();
    server.asked = [];
    await minutes(2);
    expect(server.asked).toEqual([undefined, undefined]);
  });

  it("fills in the rest of a past week a minute after its answer was lost", async () => {
    const main = open();
    await settle();
    server.lost = "2026-12-20";
    fireEvent.change(main.getByLabelText("Pick a day"), { target: { value: "2026-12-18" } });
    await settle();
    expect(days().slice(4).map((d) => /not loaded/.test(d.getAttribute("aria-label")!))).toEqual([false, true, true]);
    await minutes(1);
    expect(days().map((d) => d.getAttribute("aria-label")).join()).not.toContain("not loaded");
  });
});

describe("a copy saved this morning, opened with no internet this afternoon", () => {
  it("is judged by when it was read: its arrows stay and nothing is said to have stopped", async () => {
    vi.setSystemTime(new Date("2026-12-23T09:00:00Z"));
    server.saved = { data: sampleHome("2026-12-23"), source: "cached", fetchedAt: new Date().toISOString() };
    vi.setSystemTime(new Date("2026-12-23T15:00:00Z"));
    const main = open();
    await settle();
    expect(main.getByText(/Showing the copy saved 6 hours ago/)).toBeTruthy();
    for (const name of ["Today's sales", "This week", "Gross profit", "Year so far"])
      expect(main.getByRole("region", { name }).querySelector(".figure .trend"), name).toBeTruthy();
    expect(main.getByRole("region", { name: "Sync status" }).querySelector(".mark")).toBeNull();
    expect(document.body.textContent).not.toContain("aren't coming in");
  });
});

describe("an app left open into a new week", () => {
  /** Open on Sunday at 2pm with £120 taken. Sunday ends on £450. Then it is Monday morning. */
  const leftOpen = async () => {
    vi.setSystemTime(new Date("2026-12-20T14:00:00Z"));
    server.took = { "2026-12-20": 12_000 };
    const main = open();
    await settle();
    expect(days()[6]!.getAttribute("aria-label")).toContain("£120.00");
    server.took = { "2026-12-20": 45_000 };
    vi.setSystemTime(new Date("2026-12-21T09:00:00Z"));
    return main;
  };
  const friday = async (main: ReturnType<typeof within>) => {
    fireEvent.change(main.getByLabelText("Pick a day"), { target: { value: "2026-12-18" } });
    await settle();
  };

  it("shows the whole of Sunday, not what it had when it was last looked at", async () => {
    const main = await leftOpen();
    await minutes(1);
    await friday(main);
    expect(days()[6]!.getAttribute("aria-label")).toContain("£450.00");
  });

  it("never shows the old figure, neither while loading nor when it can't load", async () => {
    const main = await leftOpen(), held = gate();
    await minutes(1);
    server.hold = held.wait;
    await friday(main);
    expect(document.body.innerHTML).not.toContain("£120.00");
    server.down = true;
    await act(async () => held.release());
    await settle();
    expect(main.getByRole("alert").textContent).toContain("Couldn't load the numbers");
    expect(document.body.innerHTML).not.toContain("£120.00");
  });

  it("doesn't call half of Sunday the whole of yesterday when Monday has no internet", async () => {
    const main = await leftOpen();
    server.down = true;
    await minutes(1);
    fireEvent.click(main.getByRole("button", { name: "Yesterday" }));
    await settle();
    expect(document.body.innerHTML).not.toContain("£120.00");
    server.down = false;
    await minutes(1);
    expect(main.getByRole("region", { name: "Sales on Sun 20 Dec" }).textContent).toContain("£450.00");
  });

  it("asks for a past week again each time, because sales can arrive late", async () => {
    const main = open();
    await settle();
    fireEvent.change(main.getByLabelText("Pick a day"), { target: { value: "2026-12-09" } });
    await settle();
    fireEvent.click(main.getByRole("button", { name: "Today" }));
    await settle();
    server.took = { "2026-12-13": 98_765 };
    fireEvent.change(main.getByLabelText("Pick a day"), { target: { value: "2026-12-10" } });
    await settle();
    expect(days()[6]!.getAttribute("aria-label")).toContain("£987.65");
  });
});

describe("typing a date", () => {
  const box = (main: ReturnType<typeof within>) => main.getByLabelText("Pick a day") as HTMLInputElement;
  const type = async (main: ReturnType<typeof within>, value: string) => { fireEvent.change(box(main), { target: { value } }); await settle(); };

  it("ignores a day that hasn't come, so this week's sales never stand under next week's dates", async () => {
    const main = open();
    await settle();
    const before = days().map((d) => d.getAttribute("aria-label"));
    server.asked = [];
    await type(main, "2026-12-28");
    expect(days().map((d) => d.getAttribute("aria-label"))).toEqual(before);
    expect(server.asked).toEqual([]);
    expect(box(main).value).toBe("2026-12-28"); // left alone while it is being typed
    fireEvent.blur(box(main));
    expect(box(main).value).toBe("2026-12-23");
  });

  it("waits for the whole year before loading anything", async () => {
    const main = open();
    await settle();
    server.asked = [];
    for (const soFar of ["0002-12-09", "0020-12-09", "0202-12-09"]) await type(main, soFar);
    expect(server.asked).toEqual([]);
    await type(main, "2026-12-09");
    expect(chosen()).toEqual(["Wed 9 Dec:"]);
    fireEvent.click(main.getByRole("button", { name: "Yesterday" }));
    await settle();
    expect(box(main).value).toBe("2026-12-22");
  });
});

describe("opening another page", () => {
  const html = document.documentElement;
  afterEach(() => { html.scrollTop = 0; });

  it("starts at its top, with the keyboard inside it", async () => {
    const main = open();
    await settle();
    expect(document.activeElement).toBe(document.body); // not taken when the app first opens
    html.scrollTop = 900;
    fireEvent.click(main.getByRole("link", { name: /^Out of stock/ }));
    await settle();
    expect(window.location.pathname).toBe("/stock");
    expect(html.scrollTop).toBe(0);
    expect(document.activeElement).toBe(screen.getByRole("main"));
  });

  it("leaves the place alone when an item is opened, and on Back, where the browser puts it back itself", async () => {
    const main = open();
    await settle();
    fireEvent.click(main.getByRole("link", { name: /^Out of stock/ }));
    html.scrollTop = 400;
    fireEvent.click((await main.findAllByRole("button", { expanded: false }))[1]!);
    expect(html.scrollTop).toBe(400);
    vi.useRealTimers();
    act(() => window.history.go(-2));
    await waitFor(() => expect(window.location.pathname).toBe("/"));
    expect(html.scrollTop).toBe(400);
  });
});

/** Rows of buttons 100 wide in a space 300 wide: jsdom lays nothing out itself. */
function giveSizes() {
  const box = (left: number, width: number) => ({ left, width, right: left + width, top: 0, height: 40, bottom: 40, x: left, y: 0, toJSON() {} }) as DOMRect;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const row = this.parentElement?.closest(".seg");
    if (!row) return box(0, 300);
    return box([...row.querySelectorAll("button")].indexOf(this as HTMLButtonElement) * 100 - row.scrollLeft, 100);
  });
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(300);
  vi.spyOn(Element.prototype, "scrollWidth", "get").mockImplementation(function (this: Element) { return Math.max(300, this.querySelectorAll("button").length * 100); });
  const moved: Element[] = [];
  Element.prototype.scrollTo = function (this: Element, o?: ScrollToOptions | number) {
    moved.push(this);
    this.scrollLeft = Math.min(Math.max((o as ScrollToOptions).left ?? 0, 0), this.scrollWidth - 300);
  } as typeof Element.prototype.scrollTo;
  return moved;
}

describe("rows of choices that slide sideways", () => {
  afterEach(() => { delete (Element.prototype as { scrollTo?: unknown }).scrollTo; });
  const inSight = (row: HTMLElement) => {
    const b = row.querySelector('[aria-pressed="true"]')!.getBoundingClientRect();
    return b.left >= 0 && b.right <= 300;
  };

  it.each(["/stock?show=unchecked", "/products?show=category"])("keep the chosen one in sight after loading (%s)", async (path) => {
    const moved = giveSizes(), page = vi.fn();
    vi.stubGlobal("scrollTo", page);
    const main = open(path);
    const row = await main.findByRole("group", { name: "Show" });
    await settle();
    expect(row.scrollLeft).toBeGreaterThan(0);
    expect(inSight(row)).toBe(true);
    expect(moved.every((e) => e.classList.contains("seg"))).toBe(true);
    expect(page).not.toHaveBeenCalled();
  });

  it("and after a tap, in Home's channels too", async () => {
    giveSizes();
    const main = open();
    await settle();
    const row = main.getByRole("group", { name: "Channel" });
    fireEvent.click(within(row).getByRole("button", { name: "Cafe" }));
    expect(inSight(row)).toBe(true);
    fireEvent.click(within(row).getByRole("button", { name: /^All/ }));
    expect(inSight(row)).toBe(true);
  });
});

describe("the phone's status bar", () => {
  it("follows the device between light and dark while the app is open", async () => {
    const meta = document.head.appendChild(Object.assign(document.createElement("meta"), { name: "theme-color" }));
    let dark = false;
    const told = new Set<() => void>();
    vi.stubGlobal("matchMedia", (query: string) => ({
      get matches() { return query.includes("dark") && dark; }, media: query,
      addEventListener: (_: string, f: () => void) => { if (query.includes("dark")) told.add(f); },
      removeEventListener: (_: string, f: () => void) => void told.delete(f),
    }));
    open();
    await settle();
    expect(meta.content).toBe("#ffffff");
    dark = true;
    act(() => told.forEach((f) => f()));
    await waitFor(() => expect(meta.content).toBe("#000000"));
    meta.remove();
  });
});
