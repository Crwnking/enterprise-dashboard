import { describe, expect, it } from "vitest";
import { DEFAULT_PREFS, applyPrefs, motionAllowed, sanitisePrefs } from "../lib/prefs";
import { ago, change, money, showMore } from "../lib/format";
import { sampleHome } from "../lib/demo/home";
import { londonToday } from "../lib/home";
import { source } from "../lib/source";

describe("prefs", () => {
  it("falls back to defaults for anything unknown or broken", () => {
    expect(sanitisePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(sanitisePrefs({ look: "purple", textSize: 99, bold: "yes" })).toEqual(DEFAULT_PREFS);
  });
  it("keeps valid choices and drops unknown or repeated widgets", () => {
    const p = sanitisePrefs({ look: "black", font: "opendyslexic", bold: true, home: ["year", "bogus", "year", "today"] });
    expect(p).toMatchObject({ look: "black", font: "opendyslexic", bold: true, home: ["year", "today"] });
  });
  it("puts the choices on the page as data attributes", () => {
    const el = document.createElement("html");
    applyPrefs({ ...DEFAULT_PREFS, look: "mixed", textSize: "xlarge", bold: true }, el);
    expect(el.dataset).toMatchObject({ look: "mixed", text: "xlarge", bold: "true" });
  });
  it("lets the app switch override the device's motion setting", () => {
    expect(motionAllowed({ ...DEFAULT_PREFS, motion: "off" })).toBe(false);
    expect(motionAllowed({ ...DEFAULT_PREFS, motion: "on" })).toBe(true);
  });
});

describe("format", () => {
  it("formats pence as pounds", () => {
    expect(money(123456)).toBe("£1,234.56");
    expect(money(123456, true)).toBe("£1,235");
    expect(money(-400)).toBe("-£4.00");
  });
  it("describes change with an arrow and words, never colour alone", () => {
    expect(change(1120, 1000, "last week")).toMatchObject({ trend: "up", label: "▲ 12%", spoken: "up 12% on last week" });
    expect(change(970, 1000, "last week")).toMatchObject({ trend: "down", label: "▼ 3%" });
    expect(change(1002, 1000, "x").trend).toBe("flat");
    expect(change(500, 0, "x").label).toBe("▲ New");
    expect(change(0, 0, "x").trend).toBe("none");
  });
  it("never shows a bigger loss as good news", () => {
    expect(change(-20000, -5000, "x")).toMatchObject({ trend: "down", label: "▼ Down" });
    expect(change(-1000, 0, "x").trend).toBe("down");
    expect(change(3000, -5000, "x")).toMatchObject({ trend: "up", label: "▲ Up" });
    expect(change(-5000, -5000, "x").trend).toBe("flat");
  });
  it("says how long ago", () => {
    const now = Date.parse("2026-12-21T12:00:00Z");
    expect(ago("2026-12-21T11:56:00Z", now)).toBe("4 minutes ago");
    expect(ago("2026-12-20T11:00:00Z", now)).toBe("yesterday");
    expect(ago(null, now)).toBe("never");
  });
});

describe("dates", () => {
  it("uses the London date, not UTC", () => {
    expect(londonToday(new Date("2026-06-30T23:30:00Z"))).toBe("2026-07-01");
    expect(londonToday(new Date("2026-12-31T23:30:00Z"))).toBe("2026-12-31");
  });
});

describe("the demo", () => {
  it("agrees with itself: on a Monday, today is the week so far", () => {
    const s = sampleHome("2026-12-21");
    expect(s.week.current.all).toEqual(s.today.all);
    expect(s.week.previous.all).toEqual(s.compare_today.all);
    expect(s.year.current.all.sales_pence).toBeGreaterThan(s.week.current.all.sales_pence);
  });
  it("says it is made up, and adds up", () => {
    const s = sampleHome("2026-12-23"); // a Wednesday
    expect(source.sample).toBe(true);
    const t = s.today;
    expect(t.shop.sales_pence + t.online.sales_pence + t.cafe.sales_pence).toBe(t.all.sales_pence);
    expect(s.week.from).toBe("2026-12-21");
    expect(s.week_days.filter((d) => d.sales === null)).toHaveLength(4);
    for (const d of s.week_days.filter((x) => x.sales))
      expect(d.sales!.shop + d.sales!.online + d.sales!.cafe).toBe(d.sales!.all);
  });
});

describe("the button under a list", () => {
  it("never says more of what it already shows", () => {
    expect([showMore(20, 45), showMore(20, 2), showMore(50, 1234)]).toEqual(["Show 20 more of 45", "Show 2 more", "Show 50 more of 1,234"]);
  });
});
