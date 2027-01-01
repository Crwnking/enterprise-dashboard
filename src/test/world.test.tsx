/** The World and Europe views of the map, and the list of countries. Orders are made up. */
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PlaceMap } from "../components/PlaceMap";
import { abroad, countryName, type Area, type Country, type Figures, type LocationPage } from "../lib/location";
import { landsOf, readSpots } from "../lib/map";
import { EUROPE, HEIGHT, SPOTS, WIDTH } from "../lib/worldData";

const f = (orders: number, each = 1000): Figures => ({ orders, sales_pence: orders * each, delivery_pence: 0, free: 0 });
const land = (country: string, now: number, each?: number): Country => ({ country, now: f(now, each), before: f(0) });
const spots = readSpots(SPOTS), lands = [land("GB", 640), land("US", 24), land("CA", 18), land("ES", 9), land("SE", 6), land("XX", 2), land("DE", 0)];
const areas: Area[] = [{ area: "M", now: f(20), before: f(0), districts: [{ district: "M1", now: f(20), before: f(0) }] }];
const says = () => screen.getByRole("status").textContent, map = () => screen.findByRole("application");
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
beforeEach(() => localStorage.clear());

describe("the world's data", () => {
  it("has a point for large and small countries on every continent, inside the picture", () => {
    for (const c of "GB US CA MX BR AR CL AU NZ FJ FR DE ES PT IT PL SE NO IS MT LU CY EG KE ZA NG MA IN CN JP KR SG TH AE TR GI RE GP".split(" ")) expect(spots.has(c), c).toBe(true);
    expect([...spots.values()].every(([x, y]) => x > 0 && x < WIDTH && y > 0 && y < HEIGHT)).toBe(true);
  });
  it("puts countries where they are, and Europe's in its close up", () => {
    const [us, gb, fr, au, jp, mt] = ["US", "GB", "FR", "AU", "JP", "MT"].map((c) => spots.get(c)!) as [number, number][];
    expect(us![0] < gb![0] && gb![0] < fr![0] + 400 && fr![0] < jp![0] && au![1] > jp![1] && mt![1] > fr![1]).toBe(true);
    const inside = (c: string) => { const [x, y] = spots.get(c)!; return x > EUROPE[0] && x < EUROPE[2] && y > EUROPE[1] && y < EUROPE[3]; };
    expect("GB IE FR ES PT NL BE DE AT CH IT MT GR CY PL SE NO FI IS LT BG HR".split(" ").filter((c) => !inside(c))).toEqual([]);
    expect(["US", "JP", "AU", "IN"].filter(inside)).toEqual([]);
  });
});

it("compares countries with each other, not with the UK, which has a mark of its own", () => {
  const pins = landsOf(lands, spots), r = (c: string) => pins.find((p) => p.code === c)!.r;
  expect(pins.map((p) => [p.code, p.home])).toEqual([["GB", true], ["US", false], ["CA", false], ["ES", false], ["SE", false]]);
  expect((r("US") / r("ES")) ** 2).toBeCloseTo(24 / 9, 5);
});

it("names countries, and leaves a code it doesn't know as it is", () => { expect([countryName("FR"), countryName("AE"), countryName("XX"), countryName("?")]).toEqual(["France", "United Arab Emirates", "XX", "?"]); });

it("counts what went abroad, and gives no share when refunds make it senseless", () => {
  const d = (countries: Country[] | undefined, pence: number) => ({ now: { ...f(1), sales_pence: pence }, countries }) as unknown as LocationPage;
  expect(abroad(d([land("GB", 10), land("US", 2), land("MT", 1), land("DE", 0)], 13000))).toEqual({ countries: 2, orders: 3, pence: 3000, share: 3000 / 13000 });
  expect([abroad(d([land("US", 2)], 1000)).share, abroad(d([land("US", 2, -10)], 1000)).share]).toEqual([null, null]);
  expect(abroad(d(undefined, 1000))).toEqual({ countries: 0, orders: 0, pence: 0, share: null });       // a source that doesn't know countries
});

describe("the world on the map", () => {
  it("starts on the world, says what isn't drawn, and goes through the countries with the arrow keys", async () => {
    render(<PlaceMap areas={areas} countries={lands} />); const box = await map();
    expect(box.getAttribute("aria-label")).toMatch(/^Map of the world\./);
    expect(document.querySelectorAll(".pins [data-code]")).toHaveLength(5);
    expect(screen.getByText("2 orders to places the map doesn't know aren't drawn.")).toBeTruthy();
    fireEvent.keyDown(box, { key: "ArrowRight" }); expect(says()).toBe("United Kingdom: 640 orders, £6,400.00");
    fireEvent.keyDown(box, { key: "ArrowRight" }); expect(says()).toBe("United States: 24 orders, £240.00");
  });
  it("shows Europe close up, with the rest owned up to, and forgets a country that isn't in it", async () => {
    render(<PlaceMap areas={areas} countries={lands} />); const box = await map();
    fireEvent.keyDown(box, { key: "ArrowRight" }); fireEvent.keyDown(box, { key: "ArrowRight" }); press("Europe");
    expect(says()).toMatch(/^Bigger circles/);
    expect([...document.querySelectorAll(".pins [data-code]")].map((c) => c.getAttribute("data-code"))).toEqual(["ES", "SE", "GB"]);      // the UK last, so it is on top
    expect(screen.getByText("44 orders to the rest of the world aren't drawn.")).toBeTruthy();
  });
  it("opens the UK's places from its mark, by key or button, and keeps the keyboard on the map", async () => {
    render(<PlaceMap areas={areas} countries={lands} />); const box = await map();
    fireEvent.keyDown(box, { key: "ArrowRight" }); press("Show the UK close up");
    await screen.findByText(/Contains OS data/);
    expect((await map()).getAttribute("aria-label")).toMatch(/^Map of the UK\./);
    expect(document.querySelector('.pins [data-code="M"]')).toBeTruthy();
    press("World"); expect((await map()).getAttribute("aria-label")).toMatch(/^Map of the world\./);
    const again = await map(); fireEvent.keyDown(again, { key: "ArrowRight" }); fireEvent.keyDown(again, { key: "Enter" });
    await screen.findByText(/Contains OS data/); expect(document.activeElement).toBe(await map()); expect(await map()).toBe(again);      // the same box, never taken away
  });
  it("keeps the same buttons while it loads, so an early press isn't lost", async () => {
    render(<PlaceMap areas={areas} countries={lands} />); const uk = screen.getByRole("button", { name: "UK" });
    uk.focus(); await map(); expect(screen.getByRole("button", { name: "UK" })).toBe(uk); expect(document.activeElement).toBe(uk);
    fireEvent.click(uk); expect(uk.getAttribute("aria-pressed")).toBe("true"); await screen.findByText(/Contains OS data/);
  });
  it("stands every column inside the picture in 3D, with the UK a ring on the ground", async () => {
    render(<PlaceMap areas={areas} countries={lands} />); await map(); press("3D");
    for (const part of ["World", "Europe"]) {
      press(part); const [, top] = document.querySelector(".map-box > svg")!.getAttribute("viewBox")!.split(" ").map(Number);
      const caps = [...document.querySelectorAll(".column .cap")].map((c) => Number(c.getAttribute("cy")) - Number(c.getAttribute("ry")));
      expect(caps.length, part).toBeGreaterThan(1); expect(Math.min(...caps), part).toBeGreaterThanOrEqual(top!);
      expect(document.querySelector(".columns")!.lastElementChild!.getAttribute("class"), part).toBe("home");      // on top of its neighbours' columns
    }
  });
  it("draws the UK last, with every circle whole, and names the countries near a press", async () => {
    const all = "GB AT BE BG CY CZ DE DK EE ES FI FR GR HR HU IE IS IT LT LU LV MT NL NO PL PT RO SE SI SK".split(" ").map((c, i) => land(c, i ? 30 : 640));
    render(<PlaceMap areas={areas} countries={all} />); await map();
    for (const part of ["World", "Europe"]) {
      press(part); const [, , w, h] = document.querySelector(".map-box > svg")!.getAttribute("viewBox")!.split(" ").map(Number), pins = [...document.querySelectorAll(".pins [data-code]")], n = (c: Element, k: string) => Number(c.getAttribute(k));
      expect(pins.at(-1)!.getAttribute("data-code"), part).toBe("GB");
      for (const c of pins) expect(n(c, "cx") - n(c, "r") >= 0 && n(c, "cx") + n(c, "r") <= w! && n(c, "cy") - n(c, "r") >= 0 && n(c, "cy") + n(c, "r") <= h!, `${part} ${c.getAttribute("data-code")}`).toBe(true);
    }
    const nl = document.querySelector('[data-code="NL"]')!, [, , w, h] = document.querySelector(".map-box > svg")!.getAttribute("viewBox")!.split(" ").map(Number);
    fireEvent(document.querySelector(".map-box > svg")!, new MouseEvent("pointerup", { bubbles: true, clientX: Number(nl.getAttribute("cx")) - w! / 2, clientY: Number(nl.getAttribute("cy")) - h! / 2 }));
    expect(screen.getByRole("group", { name: "Near here" }).textContent).toMatch(/Netherlands|Belgium/);
  });
  it("is the UK alone, with no choice of view, until an order has gone abroad", async () => {
    render(<PlaceMap areas={areas} countries={[land("GB", 20)]} />);
    expect((await map()).getAttribute("aria-label")).toMatch(/^Map of the UK\./); expect(screen.queryByRole("button", { name: "World" })).toBeNull();
  });
});
