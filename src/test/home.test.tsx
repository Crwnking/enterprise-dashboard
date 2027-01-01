import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { App } from "../App";
import { roundUp, WeekChart } from "../components/widgets";
import { sampleHome } from "../lib/demo/home";
import { change, money, shortMoney } from "../lib/format";
import { DEFAULT_PREFS, sanitisePrefs } from "../lib/prefs";

const open = (path = "/") => { window.history.pushState({}, "", path); render(<App />); return within(screen.getByRole("main")); };
afterEach(() => window.history.pushState({}, "", "/"));

describe("the week chart", () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-23T15:00:00Z")); });
  afterEach(() => vi.useRealTimers());
  const chart = async (main: ReturnType<typeof within>) => within(await main.findByRole("group", { name: /^Sales each day/ })).getAllByRole("button") as HTMLButtonElement[];
  const picked = (days: HTMLButtonElement[]) => days.filter((d) => d.getAttribute("aria-pressed") === "true").map((d) => d.getAttribute("aria-label")!.slice(0, 10));

  it("has a button for each day, reads out both figures, and can't open days still to come", async () => {
    const days = await chart(open());
    const tue = sampleHome("2026-12-23").week_days[1]!;
    expect(days).toHaveLength(7);
    expect(days[1]!.getAttribute("aria-label")).toBe(`Tue 22 Dec: ${money(tue.sales!.all)}, the week before ${money(tue.previous.all)}`);
    expect(days.map((d) => d.disabled)).toEqual([false, false, false, true, true, true, true]);
    expect(days[4]!.getAttribute("aria-label")).toContain("still to come");
    expect(picked(days)).toEqual(["Wed 23 Dec"]);
  });

  it("opens the day that was pressed and keeps the rest of the week", async () => {
    const main = open();
    fireEvent.click((await chart(main))[1]!);
    expect(await main.findByRole("heading", { name: "Sales on Tue 22 Dec" })).toBeTruthy();
    expect(main.getByRole("heading", { name: "Week to Tue 22 Dec" })).toBeTruthy();
    const days = await chart(main);
    expect(picked(days)).toEqual(["Tue 22 Dec"]);
    expect(days[2]!.getAttribute("aria-label")).toContain(money(sampleHome("2026-12-23").today.all.sales_pence));
    fireEvent.click(days[2]!);
    expect(await main.findByRole("heading", { name: "Today's sales" })).toBeTruthy();
  });

  it("fills in the days after the one picked in an older week", async () => {
    const main = open();
    fireEvent.change(await main.findByLabelText("Pick a day"), { target: { value: "2026-12-09" } });
    await main.findByRole("heading", { name: "Sales on Wed 9 Dec" });
    const sunday = sampleHome("2026-12-13").week_days[6]!.sales!.all;
    await waitFor(async () => expect((await chart(main))[6]!.getAttribute("aria-label")).toContain(`Sun 13 Dec: ${money(sunday)}`));
    expect(main.getByText("That week")).toBeTruthy();
  });

  it("draws a day that gave back more than it took under the £0 line, to the same scale", () => {
    const took = [30_000, -9_000, 12_000];
    const days = sampleHome("2026-12-23").week_days.map((d, i) => ({ ...d, sales: d.sales && { ...d.sales, all: took[i]! }, previous: { ...d.previous, all: 20_000 } }));
    const { container } = render(<WeekChart days={days} channel="all" picked="2026-12-23" />);
    const below = [...container.querySelectorAll<HTMLElement>(".below .is-now")];
    expect(container.querySelector<HTMLElement>(".plot")!.style.getPropertyValue("--under")).toBe("0.25"); // £100 of £400
    expect(below.map((b) => b.style.visibility === "hidden")).toEqual([true, false, true, true, true, true, true]);
    expect(below[1]!.style.getPropertyValue("--v")).toBe("90%");
    expect([...container.querySelectorAll(".lines b")].map((b) => b.textContent)).toEqual(["£300", "£150", "£0", "-£100"]);
    expect(container.querySelectorAll(".day")[1]!.getAttribute("aria-label")).toContain("-£90.00");
    cleanup();
    expect(render(<WeekChart days={sampleHome("2026-12-23").week_days} channel="all" picked="2026-12-23" />).container.querySelector(".below")).toBeNull();
  });

  it("rounds the top of the chart up to an easy number", () => {
    expect([0, 1_000, 30_103, 40_001, 99_999, 1_234_567].map(roundUp)).toEqual([1_000, 1_000, 40_000, 50_000, 100_000, 2_000_000]);
    expect([40_000, 250_000, 2_000_000].map(shortMoney)).toEqual(["£400", "£2.5k", "£20k"]);
  });
});

describe("Home's layout", () => {
  const order = (main: ReturnType<typeof within>) => main.getAllByRole("region").map((r: HTMLElement) => r.getAttribute("aria-labelledby")!.slice(2));

  it("moves a part among its neighbours only, and saves the new order", async () => {
    const main = open();
    await main.findByRole("heading", { name: "Things to do" });
    expect(order(main)).toEqual(DEFAULT_PREFS.home);
    fireEvent.click(main.getByRole("button", { name: "Edit home" }));
    const press = (name: string) => main.getByRole("button", { name }) as HTMLButtonElement;
    expect(press("Move Things to do earlier").disabled).toBe(true);
    expect(press("Move This week later").disabled).toBe(true);
    fireEvent.click(press("Move Stock earlier"));
    expect(order(main)).toEqual(["today", "week", "stock", "todo", "reorder", "sync", "profit", "year", "top"]);
    expect(JSON.parse(localStorage.getItem("enterprise-dashboard.prefs")!).home.slice(2, 4)).toEqual(["stock", "todo"]);
  });

  it("keeps any order somebody chose, and an empty one", () => {
    const old = ["today", "week", "profit", "stock", "reorder", "sync", "year", "todo", "top"];
    expect(sanitisePrefs({ home: old }).home).toEqual(old);
    expect(sanitisePrefs({ home: old.slice(1) }).home).toEqual(old.slice(1));
    expect(sanitisePrefs({ home: [] }).home).toEqual([]);
  });
});

describe("counting with plus and minus", () => {
  it("is a tally: it starts from nothing, not from the number here now", async () => {
    const main = open("/stock?item=p0-1"); // 5 here now
    const box = await main.findByRole("textbox", { name: /Counted it/ }) as HTMLInputElement;
    const press = (name: string) => main.getByRole("button", { name }) as HTMLButtonElement;
    expect(press("One fewer").disabled).toBe(true);
    for (let i = 0; i < 3; i++) fireEvent.click(press("One more"));
    expect(box.value).toBe("3");
    expect(main.queryByText(/here now/)).toBeNull();
    fireEvent.change(box, { target: { value: "12" } });
    fireEvent.click(press("One fewer"));
    expect(box.value).toBe("11");
    fireEvent.change(box, { target: { value: "0" } });
    expect(press("One fewer").disabled).toBe(true);
  });

  it("leaves alone something typed that isn't a count", async () => {
    const main = open("/stock?item=p0-1");
    const box = await main.findByRole("textbox", { name: /Counted it/ }) as HTMLInputElement;
    fireEvent.change(box, { target: { value: "123456" } });
    for (const name of ["One fewer", "One more"]) expect((main.getByRole("button", { name }) as HTMLButtonElement).disabled).toBe(true);
    expect(main.getByText(/That's too many/)).toBeTruthy();
  });
});

describe("Home's stock lines", () => {
  it("each open exactly the items they counted", async () => {
    const main = open();
    await main.findByRole("heading", { name: "Items to order" });
    const lines = ["Stock", "Items to order"].flatMap((name) => within(main.getByRole("region", { name })).getAllByRole("link"))
      .map((a) => ({ to: a.getAttribute("href")!, n: Number(a.querySelector(".num")!.textContent!.replace(/\D/g, "")) }));
    expect(lines).toHaveLength(4);
    for (const { to, n } of lines) {
      cleanup();
      const stock = open(to);
      const list = await stock.findByRole("list", { name: "List of items" });
      expect([to, within(list).getAllByRole("button").length]).toEqual([to, n]);
    }
  });
});

describe("the open item", () => {
  it("closes with Escape or its Close button, and puts the keyboard back on its row", async () => {
    const main = open("/stock?item=p0-1");
    fireEvent.keyDown(await main.findByRole("textbox", { name: /Counted it/ }), { key: "Escape" });
    await waitFor(() => expect(main.queryByRole("textbox", { name: /Counted it/ })).toBeNull());
    const row = within(main.getByRole("list", { name: "List of items" })).getAllByRole("button")[0]!;
    expect(document.activeElement?.textContent).toContain("Medium");
    fireEvent.click(row);
    fireEvent.click(await main.findByRole("button", { name: "Close" }));
    await waitFor(() => expect(main.queryByRole("textbox", { name: /Counted it/ })).toBeNull());
    expect(document.activeElement).toBe(row);
  });
});

describe("figures that would be silly", () => {
  it("doesn't print a huge percentage against a day that took almost nothing", () => {
    expect(change(1_234_567, 150, "last week").label).toBe("▲ over 999%");
    expect(change(1_499, 150, "last week").label).toBe("▲ 899%");
  });
  it("never says 100% down while something was still sold", () => {
    expect(change(250, 100_000, "last week").label).toBe("▼ over 99%");
    expect(change(0, 100_000, "last week").label).toBe("▼ 100%");
    expect(change(99_700, 50_000, "last week").label).toBe("▲ 99%");
  });
  it("shows the worst-case data only when the address asks for it", async () => {
    const todayAt = async (address: string) => { window.history.pushState({}, "", address); vi.resetModules(); return (await import("../lib/demo/choice")).pretend().home("2026-12-23").today; };
    const plain = sampleHome("2026-12-23").today;
    expect(await todayAt("/")).toEqual(plain);
    expect(await todayAt("/?data=toString")).toEqual(plain);
    expect((await todayAt("/?data=worst")).shop.sales_pence).toBeLessThan(0);
  });
});
