import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { plainError, WIDGET_DEFS } from "../components/widgets";
import { sampleHome } from "../lib/demo/home";
import { cutShort, missingSales, type HomeSummary, type ReportChannel } from "../lib/home";
import type { WidgetId } from "../lib/prefs";

function show(id: WidgetId, edit: (d: HomeSummary) => void) {
  const data = sampleHome("2026-12-23");
  edit(data);
  return render(<MemoryRouter>{WIDGET_DEFS[id].render({ data, at: Date.now(), channel: "all", motion: false })}</MemoryRouter>).container;
}
const week = (d: HomeSummary, now: [number, number], before: [number, number]) => {
  [d.week.current.all.profit_pence, d.week.current.all.cost_coverage] = now;
  [d.week.previous.all.profit_pence, d.week.previous.all.cost_coverage] = before;
};

describe("profit arrows", () => {
  it("shows the change when nearly all costs are known both times", () => {
    expect(show("profit", (d) => week(d, [1100, 0.97], [1000, 0.95])).textContent).toContain("▲ 10%");
  });
  it("shows no arrow when entering costs, not trading, moved the figure", () => {
    const text = show("profit", (d) => week(d, [5000, 0.95], [1000, 0.2])).textContent;
    expect(text).not.toMatch(/[▲▼]/);
    expect(text).toContain("No change shown yet");
  });
});

describe("other cards", () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-26T15:00:00Z")); });
  afterEach(() => vi.useRealTimers());

  it("says what time earlier figures run to while the day is going", () => {
    show("today", (d) => { d.compare_until = "11:30"; });
    expect(screen.getByText(/by 11:30 on Wed,? 16 Dec/, { selector: ".note" })).toBeTruthy();
  });
  const stop = (d: HomeSummary, ch: string, at: string) => { d.sync.find((s) => s.channel === ch)!.last_success_at = at; };
  it("shows no arrow beside a channel whose sales stopped arriving before the day was over", () => {
    const split = (edit: (d: HomeSummary) => void) => [...show("today", (d) => {
      d.today.shop.sales_pence = d.today.online.sales_pence = 0;
      edit(d);
    }).querySelectorAll(".split-row")].map((r) => /[▲▼]/.test(r.textContent!));
    const long = new Date("2026-12-23T01:00:00Z").toISOString();
    expect(split(() => {})).toEqual([true, true, true]);                       // both arriving: £0.00 is real
    expect(split((d) => stop(d, "till", long))).toEqual([false, true, false]);
    expect(split((d) => stop(d, "website", long))).toEqual([true, false, true]);
    // it stopped after the day being looked at was over, so that day's £0.00 is real
    expect(split((d) => { stop(d, "till", "2026-12-24T09:00:00Z"); })).toEqual([true, true, true]);
  });
  it("nor beside the total, the week, its profit or the year, whatever had come in by then", () => {
    vi.setSystemTime(new Date("2026-12-24T15:00:00Z"));
    /** The till stopped at 6 this morning, after £30. */
    const arrow = (id: WidgetId, channel: ReportChannel) => {
      const data = sampleHome("2026-12-24");
      data.today.shop.sales_pence = 3_000;
      stop(data, "till", "2026-12-24T06:00:00Z");
      const { container } = render(<MemoryRouter>{WIDGET_DEFS[id].render({ data, at: Date.now(), channel, motion: false })}</MemoryRouter>);
      return !!container.querySelector(".figure .trend");
    };
    expect((["today", "week", "profit", "year"] as const).map((id) => [arrow(id, "all"), arrow(id, "shop"), arrow(id, "online")])).toEqual(Array(4).fill([false, false, true]));
  });
  it("shows no fall for the year in early January, when the till's sales stop before the year does", () => {
    vi.setSystemTime(new Date("2027-01-05T15:00:00Z"));
    const arrows = (channel: ReportChannel, tillStopped: boolean) => {
      const data = sampleHome("2027-01-05");
      if (tillStopped) {
        data.sync = data.sync.filter((s) => s.channel === "website");
        for (const p of [data.today, data.week.current, data.year.current]) for (const c of ["shop", "cafe"] as const) p[c] = { ...p[c], sales_pence: 0, orders: 0, profit_pence: 0 };
      }
      return render(<MemoryRouter>{WIDGET_DEFS.year.render({ data, at: Date.now(), channel, motion: false })}</MemoryRouter>).container.querySelectorAll(".trend").length;
    };
    expect((["all", "shop", "cafe", "online"] as const).map((c) => arrows(c, true))).toEqual([0, 0, 0, 2]);
    expect(arrows("all", false)).toBe(2);
  });
  it("goes by when the figures were read, so a copy saved offline keeps its arrows", () => {
    const d = sampleHome("2026-12-26"), read = Date.parse("2026-12-26T10:00:00Z");
    for (const s of d.sync) s.last_success_at = "2026-12-26T09:58:00Z";
    expect([cutShort(d, "all", read), cutShort(d, "all", read + 5 * 3_600_000)]).toEqual([false, true]);
  });
  it("trusts the days an export covered, when the till was never connected", () => {
    const only = (day: string, sold: boolean) => {
      const d = sampleHome(day);
      d.sync = d.sync.filter((s) => s.channel === "website");
      d.today.cafe = { ...d.today.cafe, sales_pence: 0, orders: 0 };
      if (!sold) d.today.shop = { ...d.today.shop, sales_pence: 0, orders: 0 };
      return (["all", "shop", "online", "cafe"] as const).map((c) => cutShort(d, c, Date.now()));
    };
    expect(only("2026-12-15", true)).toEqual([false, false, false, false]);
    expect(only("2026-12-26", false)).toEqual([true, true, false, true]); // the export had ended by then
  });
  it("keeps items that were never counted out of the ones needing attention", () => {
    const text = show("stock", (d) => { d.stock = { tracked: 9, not_counted: 7, out: 1, low: 1, reorder: 0 }; }).textContent;
    expect(text).toMatch(/^2 items need attention, of 9 tracked/);
    expect(text).toContain("No stock number7");
  });
});

describe("before the first import", () => {
  const none = { sales_pence: 0, orders: 0, net_pence: 0, profit_pence: null, cost_coverage: null };
  const empty = (d: HomeSummary, ...channels: ("shop" | "online" | "cafe" | "all")[]) => {
    for (const c of channels) for (const t of [d.today, d.week.current, d.week.previous, d.year.current, d.year.previous]) t[c] = { ...none };
  };
  const nothing = (d: HomeSummary) => {
    empty(d, "shop", "online", "cafe", "all");
    d.sync = []; d.top_items = []; d.last_order_at = null;
    d.stock = { tracked: 0, not_counted: 0, out: 0, low: 0, reorder: 0 };
    d.todo = { uncategorised: 0, pending_changes: 0, stock_clashes: 0, barcode_clashes: 0, vat_unknown: 0 };
  };

  it("never shows a zero or an all clear for sales it doesn't have", () => {
    for (const id of ["today", "week", "profit", "year", "top", "stock", "reorder", "todo", "sync"] as const) {
      const text = show(id, nothing).textContent;
      expect(text, id).not.toMatch(/£0|All clear|None either time|No sales with a product|never/);
    }
    const d = sampleHome("2026-12-23");
    nothing(d);
    expect(missingSales(d, Date.now())).toContain("No sales have been imported yet");
  });
  it("says what is missing when only the website is in", () => {
    const onlyWebsite = (d: HomeSummary) => { empty(d, "shop", "cafe"); d.sync = d.sync.filter((s) => s.channel === "website"); };
    expect(show("today", onlyWebsite).textContent).toMatch(/ShopNo data yetOnline[^£]+£[\d.,]+CafeNo data yet/);
    const d = sampleHome("2026-12-23");
    onlyWebsite(d);
    expect(missingSales(d, Date.now())).toMatch(/^The till isn't connected yet/);
  });
  it("shows a real £0.00 once the till has been synced", () => {
    const quiet = (d: HomeSummary) => {
      nothing(d);
      d.sync = (["website", "till"] as const).map((channel) => ({ channel, last_success_at: new Date().toISOString(),
        last_failure_at: null, last_error: null, consecutive_failures: 0 }));
    };
    expect(show("today", quiet).textContent).toContain("£0.00");
    const d = sampleHome("2026-12-23");
    quiet(d);
    expect(missingSales(d, Date.now())).toBeNull();
  });
  it("says when past sales are in but new ones aren't arriving", () => {
    const d = sampleHome("2026-12-23");
    d.sync = d.sync.filter((s) => s.channel === "website");
    expect(missingSales(d, Date.now())).toMatch(/^New till sales aren't coming in/);
    d.sync[0]!.last_success_at = new Date(Date.now() - 31 * 60_000).toISOString();
    expect(missingSales(d, Date.now())).toMatch(/^New sales from the website and the till aren't coming in/);
    // a copy saved on the device is judged by when it was fetched, not by now
    expect(missingSales(d, Date.now() - 30 * 60_000)).toMatch(/^New till sales/);
  });
  it("puts a permission error in plain words", () => {
    const text = show("sync", (d) => {
      Object.assign(d.sync[0]!, { consecutive_failures: 4, last_error: "Permission missing: orders. See https://shop.example.com/help" });
    }).textContent;
    expect(text).toContain("Failing: It hasn't given permission for this yet");
    expect(text).not.toContain("shop.example.com");
  });
  it.each([
    ["The website is not answering (503)", "Not answering at the moment"],
    ["The website answered 503 Service Unavailable (request https://shop.example.com/api) after 5 tries", "Not answering at the moment"],
    ["network request failed", "Not answering at the moment"],
    ["The website refused the sign-in (401)", "The sign-in was refused"],
    ['database timed out (500)', "The dashboard's own database had a problem"],
    ['not an amount of money: "500"', 'not an amount of money: "500"'],
  ])("says it plainly: %s", (said, plain) => expect(plainError(said)).toBe(plain));
  it("says some records couldn't be read even while the till isn't connected", () => {
    const d = structuredClone(sampleHome("2026-12-23"));
    for (const y of [d.year.current, d.year.previous]) y.shop.orders = y.cafe.orders = 0;
    Object.assign(d.sync.find((s) => s.channel === "till")!, { last_success_at: null });
    Object.assign(d.sync.find((s) => s.channel === "website")!, { last_error: "2 orders or products could not be read." });
    expect(missingSales(d, Date.now())).toMatch(/^The till isn't connected yet.*Some website orders or products couldn't be read/);
  });
  it("leaves the full figures alone", () => expect(missingSales(sampleHome("2026-12-23"), Date.now())).toBeNull());
});
