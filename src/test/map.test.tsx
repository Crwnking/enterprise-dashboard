/** The map on Location: real places in the right spots, circles that match the figures, and every way of choosing one. Orders are made up. */
import { beforeAll, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { PlaceMap } from "../components/PlaceMap";
import { AREAS, type Area, type Figures } from "../lib/location";
import { COLUMN, lieBack, nearest, pinsOf, place, readSpots, skyline, tallness, viewOf } from "../lib/map";
import { HEIGHT, LAND, SPOTS, WIDTH } from "../lib/mapData";

const f = (orders: number): Figures => ({ orders, sales_pence: orders * 1000, delivery_pence: 0, free: 0 });
const area = (code: string, now: number, districts: [string | null, number][] = []): Area => ({ area: code, now: f(now), before: f(0), districts: districts.map(([district, n]) => ({ district, now: f(n), before: f(0) })) });
const spots = readSpots(SPOTS), places = [area("M", 20, [["M1", 12], ["M20", 5], [null, 3]]), area("B", 6, [["B1", 6]]), area("ZE", 1, [[null, 1]]), area("EH", 0), area("ZZ", 4)];

describe("the map's data", () => {
  it("has a point inside the picture for every area we can name, but the forces post, and for a city's districts", () => {
    expect(AREAS.filter((a) => !spots.has(a))).toEqual(["BF"]);
    expect([...spots.values()].every(([x, y]) => x > 0 && x < WIDTH && y > 0 && y < HEIGHT)).toBe(true);
    for (let i = 1; i <= 18; i++) expect(spots.has(`E${i}`), `E${i}`).toBe(true);
    expect(LAND.startsWith("M")).toBe(true);
  });
  it("puts places where they are", () => {
    const km = ([x, y]: [number, number]) => [x / 2 - 10, 1225 - y / 2].map(Math.round);          // national grid, in km
    const away = (code: string, e: number, n: number) => Math.hypot(km(spots.get(code)!)[0]! - e, km(spots.get(code)!)[1]! - n);
    for (const [code, e, n] of [["M1", 385, 398], ["B1", 407, 287], ["TR1", 182, 45], ["EH1", 326, 673], ["ZE1", 447, 1141], ["CF10", 318, 176]] as const) expect(away(code, e, n), code).toBeLessThan(5);
  });
});

describe("the circles", () => {
  it("are one for each area with orders, biggest first, sized by area; nothing is drawn where the place isn't known", () => {
    const pins = pinsOf(places, spots, null);
    expect(pins.map((p) => [p.code, p.orders, p.opens])).toEqual([["M", 20, true], ["B", 6, true], ["ZE", 1, false]]);
    expect((pins[0]!.r / pins[1]!.r) ** 2).toBeCloseTo(20 / 6, 5);
    expect(pinsOf([area("W", 2)], spots, null)[0]!.r).toBeLessThan(40);                          // two orders don't look like a crowd
    expect(pinsOf(places, spots, "M").map((p) => p.code)).toEqual(["M1", "M20"]);
  });
  it("all stay in the picture close up, for every area", () => {
    for (const a of AREAS.filter((x) => x !== "BF" && x !== "BT")) {
      const v = viewOf(a, spots, WIDTH, HEIGHT);
      expect(v.k, a).toBeGreaterThan(1);
      for (const [code, [x, y]] of spots) if (new RegExp(`^${a}\\d`).test(code)) { const [u, w] = place({ x, y }, v, WIDTH, HEIGHT); expect(u >= 0 && u <= WIDTH && w >= 0 && w <= HEIGHT, code).toBe(true); }
    }
  });
  it("a tap finds the one on top there, then the closest others, and no more than five", () => {
    const pins = pinsOf(["W", "WC", "EC", "SW", "NW", "N", "E", "SE"].map((a) => area(a, 1)), spots, null).map((pin) => ({ pin, at: [pin.x, pin.y] as [number, number] }));
    const found = nearest(pins, spots.get("EC")!, 60).map((p) => p.code);
    expect([found[0], found[1], found.length]).toEqual(["WC", "EC", 5]);       // equal circles: WC is drawn last, so it is the one seen
    expect(nearest(pins, [10, 10], 60)).toEqual([]);
  });
});

it("a press on a big circle picks that one unless a small one lies on top there", () => {
  const pin = (code: string, r: number) => ({ code, name: code, orders: 1, pence: 0, x: 0, y: 0, r, opens: false });
  const pins = [{ pin: pin("BIG", 100), at: [0, 0] as [number, number] }, { pin: pin("SMALL", 20), at: [110, 0] as [number, number] }];
  expect([nearest(pins, [70, 0], 30)[0]!.code, nearest(pins, [95, 0], 30)[0]!.code, nearest(pins, [0, 0], 30).length]).toEqual(["BIG", "SMALL", 1]);
});
it("offers close up only where a circle would be there", () => {
  const was = (code: string, d: string, now: number): Area => ({ area: code, now: f(4), before: f(9), districts: [{ district: d, now: f(now), before: f(9) }, { district: null, now: f(4 - now), before: f(0) }] });
  expect(pinsOf([was("BT", "BT9", 4), was("CF", "CF10", 0), was("M", "M1", 4)], spots, null).map((p) => [p.code, p.opens])).toEqual([["BT", false], ["CF", false], ["M", true]]);
});

describe("in 3D", () => {
  it("columns are in proportion, and every one fits in the picture, whole UK or close up", () => {
    expect(tallness(400, 800) * 2).toBe(tallness(800, 800));
    expect(tallness(2, 2)).toBeLessThan(tallness(12, 12));                                        // two orders don't look like a crowd
    for (const a of [null, ...AREAS.filter((x) => x !== "BF" && x !== "BT")]) {
      const v = viewOf(a, spots, WIDTH, HEIGHT);
      for (const [code, [x, y]] of spots) if (a ? new RegExp(`^${a}\\d`).test(code) : true) { const [u, w] = lieBack(place({ x, y }, v, WIDTH, HEIGHT), HEIGHT); expect(u >= 0 && u <= WIDTH && w <= HEIGHT && w - tallness(9, 9) >= 0, code).toBe(true); }
    }
  });
  it("a press anywhere on a column picks it, and the one in front where two overlap", () => {
    const pin = (code: string) => ({ code, name: code, orders: 1, pence: 0, x: 0, y: 0, r: 99, opens: false });
    const marks = [{ pin: pin("BACK"), at: [100, 500] as [number, number], r: COLUMN, tall: 400 }, { pin: pin("FRONT"), at: [110, 560] as [number, number], r: COLUMN, tall: 100 }];
    expect([[100, 110], [100, 300], [108, 480], [110, 560]].map((t) => nearest(marks, t as [number, number], 10)[0]?.code)).toEqual(["BACK", "BACK", "FRONT", "FRONT"]);
    expect(nearest(marks, [100, 40], 10)).toEqual([]);
    expect(nearest(marks, [110, 440], 1)[0]?.code).toBe("BACK");                                  // just above the front one's cap, which is an ellipse
  });
});

it("never cuts a column off with the empty sky", () => {
  const at = (x: number, y: number, tall: number) => ({ at: [x, y] as [number, number], tall });
  expect(skyline([at(0, 2200, 100)], HEIGHT)).toBeLessThan(lieBack([0, 0], HEIGHT)[1]);             // the top of Shetland stays in
  expect(skyline([at(0, 2200, 100), at(0, 940, 780)], HEIGHT)).toBeLessThan(160 - COLUMN);
});

describe("using it", () => {
  beforeAll(() => { SVGElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: WIDTH, height: HEIGHT }) as DOMRect; });
  const says = () => document.querySelector(".map-says")!.textContent;
  const box = () => screen.findByRole("application");
  it("goes through the places with the arrow keys, opens one with Enter, and Escape goes back", async () => {
    render(<PlaceMap areas={places} />); const map = await box();
    expect(says()).toBe("Bigger circles had more orders. Press one.");
    fireEvent.keyDown(map, { key: "ArrowRight" }); expect(says()).toBe("M, Manchester: 20 orders, £200.00");
    fireEvent.keyDown(map, { key: "ArrowLeft" }); expect(says()).toBe("ZE, Shetland: 1 order, £10.00");
    fireEvent.keyDown(map, { key: "Enter" }); expect(says()).toMatch(/^ZE/);                      // it has no district to show
    fireEvent.keyDown(map, { key: "ArrowRight" }); fireEvent.keyDown(map, { key: "Enter" });
    expect([...document.querySelectorAll("[data-code]")].map((c) => c.getAttribute("data-code"))).toEqual(["M1", "M20"]);
    expect(screen.getByText("3 orders from other M places aren't drawn.")).toBeTruthy();
    fireEvent.keyDown(map, { key: "Escape" }); expect(document.querySelectorAll("[data-code]")).toHaveLength(3);
  });
  it("never shows one place's figures beside another's button, and says what isn't drawn", async () => {
    render(<PlaceMap areas={[...places, area("BF", 7)]} />); const map = await box();
    expect(screen.getByText("11 orders from places the map doesn't know aren't drawn.")).toBeTruthy();       // BF and ZZ
    fireEvent.keyDown(map, { key: "ArrowRight" });
    const [x, y] = spots.get("ZE")!, move = new MouseEvent("pointermove", { bubbles: true, clientX: x, clientY: y }); Object.defineProperty(move, "pointerType", { value: "mouse" });
    fireEvent(document.querySelector(".map-box > svg")!, move);
    expect([says(), screen.getByText("Show M close up").style.visibility]).toEqual(["ZE, Shetland: 1 order, £10.00", "hidden"]);
    fireEvent.keyDown(map, { key: "Enter" }); expect(document.querySelectorAll("[data-code]")).toHaveLength(3);          // nor opens one place under another's name
    fireEvent.keyDown(map, { key: "ArrowRight" }); expect(says()).toMatch(/^B, /);
    expect(screen.getByText("Show B close up").style.visibility).toBe("");
  });
  it("doesn't say an area has no orders when only its district lost them", async () => {
    const { rerender } = render(<PlaceMap areas={places} />); const map = await box();
    fireEvent.keyDown(map, { key: "ArrowRight" }); fireEvent.keyDown(map, { key: "Enter" });
    rerender(<PlaceMap areas={[area("M", 4, [["M1", 0], [null, 4]])]} />);
    expect(says()).toBe("No order from M, Manchester in this time has a district to draw.");
    expect(screen.getByText("4 orders from other M places aren't drawn.")).toBeTruthy();
  });
  it("turns to 3D and back with the same places and figures, and remembers it on this device", async () => {
    const { unmount } = render(<PlaceMap areas={places} />); const map = await box();
    fireEvent.keyDown(map, { key: "ArrowRight" }); const flat = says();
    fireEvent.click(screen.getByRole("button", { name: "3D" }));
    expect([says(), screen.getByRole("button", { name: "3D" }).getAttribute("aria-pressed"), document.querySelectorAll(".column[data-code]").length, document.querySelectorAll("circle").length]).toEqual([flat, "true", 3, 0]);
    expect([...document.querySelectorAll(".column[data-code]")].map((c) => c.getAttribute("data-code"))).toEqual(["ZE", "M", "B"]);     // back to front
    // A press lands where the picture is, though its empty top is cut off.
    const mark = document.querySelector('[data-code="B"] .cap')!, top = Number(document.querySelector(".map-box > svg")!.getAttribute("viewBox")!.split(" ")[1]);
    expect(top).toBeGreaterThan(300);
    fireEvent(document.querySelector(".map-box > svg")!, new MouseEvent("pointerup", { bubbles: true, clientX: Number(mark.getAttribute("cx")), clientY: Number(mark.getAttribute("cy")) - top + top / 2 }));
    expect(says()).toMatch(/^B, /);
    fireEvent.keyDown(map, { key: "ArrowLeft" }); fireEvent.keyDown(map, { key: "Enter" }); expect(document.querySelectorAll(".column[data-code]")).toHaveLength(2);
    unmount(); render(<PlaceMap areas={places} />); await box();
    expect(says()).toBe("Taller columns had more orders. Press one.");
    fireEvent.click(screen.getByRole("button", { name: "Flat" })); expect(says()).toBe("Bigger circles had more orders. Press one.");
  });
  it("in 3D the chosen column, drawn on top, is the one a press on it picks, and hidden ones are owned up to", async () => {
    render(<PlaceMap areas={[area("M", 20), area("BL", 2)]} />); const map = await box();
    fireEvent.click(screen.getByRole("button", { name: "3D" })); fireEvent.keyDown(map, { key: "ArrowRight" }); fireEvent.keyDown(map, { key: "ArrowRight" });
    expect(says()).toMatch(/^BL, /); expect(screen.getByText("Some columns stand behind others. The list has every place.")).toBeTruthy();
    const cap = document.querySelector('[data-code="BL"] .cap')!, top = Number(document.querySelector(".map-box > svg")!.getAttribute("viewBox")!.split(" ")[1]);
    fireEvent(document.querySelector(".map-box > svg")!, new MouseEvent("pointerup", { bubbles: true, clientX: Number(cap.getAttribute("cx")), clientY: Number(cap.getAttribute("cy")) + 20 - top + top / 2 }));
    expect(says()).toMatch(/^BL, /);
    fireEvent.click(screen.getByRole("button", { name: "Flat" }));
  });
  it("offers the others near a tap, and the way in and back by button", async () => {
    render(<PlaceMap areas={[area("EC", 3, [["EC2A", 3]]), area("WC", 2), area("ZE", 1)]} />); await box();
    const [x, y] = spots.get("EC")!; fireEvent(document.querySelector("svg.x, .map svg")!, new MouseEvent("pointerup", { bubbles: true, clientX: x, clientY: y }));
    expect(says()).toMatch(/^WC, /);                                                              // the smaller one, on top of EC
    fireEvent.click(within(screen.getByRole("group", { name: "Near here" })).getByRole("button", { name: "EC" }));
    fireEvent.click(screen.getByRole("button", { name: "Show EC close up" }));
    expect([document.querySelector("[data-code]")?.getAttribute("data-code"), document.activeElement]).toEqual(["EC2A", screen.getByRole("application")]);
    fireEvent.click(screen.getByRole("button", { name: "Whole UK" }));
    expect(document.activeElement).toBe(screen.getByRole("application"));
    expect(document.querySelectorAll("[data-code]")).toHaveLength(3);
  });
});
