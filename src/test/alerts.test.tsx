import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const shop = vi.hoisted(() => ({ products: null as unknown[] | null, sales: (): unknown => null, asked: 0 }));
vi.mock("../lib/usePrefs", async () => { const { DEFAULT_PREFS } = await import("../lib/prefs"); return { usePrefs: () => ({ prefs: DEFAULT_PREFS, update: () => {}, motion: false }) }; });
vi.mock("../lib/catalogue", async (real) => ({ ...(await real<object>()), useCatalogue: () => ({ result: shop.products && { data: { products: shop.products } }, error: null }) }));
vi.mock("../lib/home", async (real) => { const home = await real<typeof import("../lib/home")>(), { sampleHome } = await import("../lib/demo/home"); return { ...home, loadHome: async (day?: string) => {
  const data = sampleHome(day ?? home.londonToday()); for (const k of Object.keys(data.todo) as (keyof typeof data.todo)[]) data.todo[k] = 0;
  return { data, source: "live", fetchedAt: new Date().toISOString() }; } }; });
vi.mock("../lib/sales", async (real) => ({ ...(await real<object>()), readSales: async () => { shop.asked++; return shop.sales(); } }));

import { Home } from "../pages/Home";
import { WIDGET_DEFS } from "../components/widgets";
import { bestSellerOut, type Option } from "../lib/catalogue";
import { sampleHome } from "../lib/demo/home";
import { dropAsk, weekDrop, type Drop } from "../lib/report";
import type { SalesPage } from "../lib/sales";

const week = { by: "week" as const, from: "2026-12-14", to: "2026-12-20" }, at = Date.parse("2026-12-21T09:00:00Z");
/** Four made-up weeks, then the one asked about. The middle of the four is £655. */
const page = (took: number, synced = "2026-12-21T08:58:00Z"): SalesPage => ({
  last_day: week.to, on_record: { online: { first: "2021-01-01", last: "2026-12-20" } }, sync: [{ channel: "website", last_success_at: synced }],
  chart: [61000, 90000, 52000, 70000, took].map((all) => ({ sales: { all } })),
}) as unknown as SalesPage;

describe("an unusual drop in sales", () => {
  it("asks for five whole weeks", () => expect(dropAsk(week)).toMatchObject({ from: "2026-11-16", to: "2026-12-20" }));
  it("is a finished week under half the middle of the 4 before it", () => {
    expect(weekDrop(page(36000), week, at)).toBeNull();
    expect(weekDrop(page(32750), week, at)).toBeNull();            // exactly half
    expect(weekDrop(page(32749), week, at)).toEqual({ week, took: 32749, usual: 65500 });
  });
  it("isn't said while that week's sales may still be coming in, or with weeks missing", () => {
    expect(weekDrop(page(0, "2026-12-20T15:00:00Z"), week, at)).toBeUndefined();
    expect(weekDrop({ ...page(0), chart: page(0).chart.slice(1) }, week, at)).toBeUndefined();
  });
});

describe("things to do", () => {
  const show = (bestOut: number, drop: Drop | null) => {
    const data = sampleHome("2026-12-23");
    for (const k of Object.keys(data.todo) as (keyof typeof data.todo)[]) data.todo[k] = 0;
    return render(<MemoryRouter>{WIDGET_DEFS.todo.render({ data, at, channel: "all", motion: false, alerts: { bestOut, drop } })}</MemoryRouter>).container;
  };
  it("lists both, each opening what it is about", () => {
    const links = [...show(3, { week, took: 32749, usual: 65500 }).querySelectorAll("a")];
    expect(links.map((a) => [a.getAttribute("href"), a.textContent])).toEqual([
      ["/reports?week=2026-12-14", "14 to 20 Dec 2026 took £327.49, less than half the usual £655.00"], ["/stock?show=best", "Best sellers out of stock3"]]);
  });
  it("still says all clear without them", () => expect(show(0, null).textContent).toContain("All clear"));
  it("counts a best seller only when it is tracked, counted and gone", () => {
    const o = { tracked: true, onHand: 0, min: null, sold: 3 } as Option;
    expect([o, { ...o, onHand: -2 }, { ...o, sold: 2 }, { ...o, onHand: 1 }, { ...o, onHand: null }, { ...o, tracked: false }].map(bestSellerOut)).toEqual([true, true, false, false, false, false]);
  });
});

describe("Home checks both itself", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-21T09:00:00Z")); shop.asked = 0; shop.products = []; });
  afterEach(() => vi.useRealTimers());
  const minutes = (n: number) => act(() => vi.advanceTimersByTimeAsync(n * 60_000));
  const jobs = () => within(screen.getByRole("region", { name: "Things to do" }));
  const open = async () => { render(<MemoryRouter><Home /></MemoryRouter>); await act(() => vi.advanceTimersByTimeAsync(10)); };

  it("asks again until last week's sales are in, never says all clear before then, and stops once it knows", async () => {
    shop.sales = () => page(10000, "2026-12-20T15:00:00Z"); await open();
    expect(jobs().queryByText(/All clear/)).toBeNull(); expect(jobs().getByText(/haven't been checked yet/)).toBeTruthy();
    shop.sales = () => { throw new Error("lost"); }; await minutes(2);
    expect(jobs().queryByText(/All clear/)).toBeNull();
    // an answer slower than the page's own refresh still counts, and isn't asked for twice
    const before = shop.asked; shop.sales = () => new Promise((done) => setTimeout(() => done(page(10000)), 150_000)); await minutes(1); await minutes(1); expect(shop.asked).toBe(before + 1); await minutes(2);
    expect(jobs().getByText(/took £100.00, less than half/)).toBeTruthy(); expect(jobs().queryByText(/haven't been checked/)).toBeNull();
    const so_far = shop.asked; await minutes(5); expect(shop.asked).toBe(so_far);
  });
  it("doesn't take an unread product list for no best sellers out", async () => {
    shop.sales = () => page(60000); shop.products = null; await open();
    expect(jobs().queryByText(/All clear/)).toBeNull(); expect(jobs().getByText(/haven't been checked yet/)).toBeTruthy();
    shop.products = []; await minutes(1); expect(jobs().getByText(/All clear/)).toBeTruthy();
  });
});
