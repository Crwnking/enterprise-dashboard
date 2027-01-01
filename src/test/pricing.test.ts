/** Pricing's sums. All figures are made up. */
import { describe, expect, it } from "vitest";
import type { Option, Product } from "../lib/catalogue";
import { earns, looksWrong, lowProfit, needsCost, packOf, priceFor, sameProfit, type Pricing } from "../lib/pricing";

const option = (id: string, title: string, price: number | null, over: Partial<Option> = {}): Option => ({ id, title, sku: "", price, tracked: true, min: null, vat: 2000, vatNote: "", vatConfirmed: true, onHand: 0, barcodes: [], sold: 0, counted: null, ...over } as Option);
const product = (...options: Option[]): Product => ({ id: "p", title: "TEST", brand: "", category: "0000", image: null, options });
const pricing = (over: Partial<Pricing> = {}): Pricing => ({ target_bp: 3000, sold: {}, costs: {}, plans: [], ...over });
const cost = (n: number) => ({ cost: n, since: null, supplier: null });

describe("one price", () => {
  it("earns what is left after VAT and cost, or says nothing when any of them is unknown", () => {
    expect(earns(600, 2000, 300)).toEqual({ profit: 200, exact: 200, margin: 40 });
    expect(earns(240, 2000, 250)).toEqual({ profit: -50, exact: -50, margin: -25 });
    for (const [p, v, c] of [[null, 2000, 1], [0, 2000, 1], [600, null, 1], [600, 2000, null], [600, 2000, undefined]] as const) expect(earns(p, v, c)).toBeNull();
  });

  it("finds the lowest .00 or .99 price that reaches the target, never one below it", () => {
    expect(priceFor(300, 2000, 4000)).toBe(600);       // exactly enough
    expect(priceFor(301, 2000, 4000)).toBe(699);
    for (let c = 1; c < 3000; c += 7) for (const vat of [0, 500, 2000]) for (const t of [1000, 3000, 6500]) {
      const p = priceFor(c, vat, t);
      expect([0, 99]).toContain(p % 100);
      expect(earns(p, vat, c)!.margin).toBeGreaterThanOrEqual(t / 100 - 1e-9);
      const lower = p % 100 === 99 ? p - 99 : p - 1;
      if (lower > 0) expect(earns(lower, vat, c)!.margin).toBeLessThan(t / 100);
    }
  });

  it("says how many fewer or more make the same profit, rounded the careful way", () => {
    const e = (exact: number) => ({ profit: Math.round(exact), exact, margin: 0 });
    expect(sameProfit(e(200), e(300))).toEqual({ way: "fewer", percent: 33 });
    expect(sameProfit(e(300), e(200))).toEqual({ way: "more", percent: 50 });
    expect(sameProfit(e(300), e(280))).toEqual({ way: "more", percent: 8 });
    expect(sameProfit(e(200), e(200))).toEqual({ way: "same", percent: 0 });
    expect(sameProfit(e(-1), e(200))).toBeNull();
    expect(sameProfit(e(200), e(0))).toBeNull();
    // from the real profit, not the one rounded to a penny for show: 10p to 11p with VAT, cost 7p
    expect(sameProfit(earns(10, 2000, 7), earns(11, 2000, 7))).toEqual({ way: "fewer", percent: 38 });
    expect(sameProfit(earns(100, 2000, 58), earns(105, 2000, 58))).toEqual({ way: "fewer", percent: 14 });
  });
});

describe("the lists", () => {
  it("reads a pack's size from its name, and never from its measurements", () => {
    expect(["Blue / 20 pcs", "Pack of 12", "50 pack", "40 x 30 cm", "400 x 300", "Red", "100ml", "Size 5 pack of 10", "5 Pack Of 3"].map(packOf)).toEqual([20, 12, 50, null, null, null, null, 10, 3]);
  });

  it("finds free ones, a slipped decimal point, and a bigger pack that is cheaper, each with its reason", () => {
    const pots = product(option("a", "Size 15 / pack of 5", 600), option("b", "Size 15 / pack of 10", 1100), option("c", "Size 15 / pack of 20", 250000), option("d", "Size 10 / pack of 5", 450), option("e", "Size 10 / pack of 20", 400));
    const frames = product(option("f", "40 x 30 cm", 1450), option("g", "10 x 15 cm", 425), option("h", "13 x 18 cm", 0), option("i", "20 x 25 cm", 0, { onHand: 3 }));
    const found = looksWrong([pots, frames]);
    expect(found.map((w) => w.option.id)).toEqual(["i", "c", "e", "h"]);
    expect(found[0]!.why).toMatch(/order it for nothing/);
    expect(found[1]!.why).toBe("£125.00 for each one in the pack, when £1.15 is usual for this product. At that, 20 would be about £23.00.");
    expect(found[2]!.why).toBe("Costs less than the pack of 5 of the same kind, which is £4.50.");
    // the dear one is the mistake: the bigger pack that costs less than it is fine
    expect(looksWrong([product(option("a", "Size 15 / pack of 10", 1100), option("b", "Size 15 / pack of 20", 90000), option("c", "Size 15 / pack of 30", 2400), option("d", "Size 15 / pack of 5", 600))]).map((w) => w.option.id)).toEqual(["b"]);
    // fair prices: one on its own, and a bigger size
    expect(looksWrong([product(option("a", "Single, 1 pack", 250), option("b", "Pack of 50", 1800), option("c", "Pack of 100", 3000))])).toEqual([]);
    expect(looksWrong([product(option("a", "Size 10 / pack of 10", 250), option("b", "Size 15 / pack of 10", 350), option("c", "Size 20 / pack of 10", 500), option("d", "Size 40 / pack of 10", 1900))])).toEqual([]);
    expect(looksWrong([product(option("a", "Size 10 / pack of 10", 900), option("b", "Size 20 / pack of 10", 1300), option("c", "Size 15 / pack of 20", 160000), option("d", "Size 15 / pack of 10", 1100))]).map((w) => w.why)).toEqual(["£80.00 for each one in the pack, when £1.10 is usual for this product. At that, 20 would be about £22.00."]);
    // inside one kind, over 4 times as dear is a slip and just under isn't
    const third = (price: number) => looksWrong([product(option("a", "Pack of 10", 1000), option("b", "Pack of 20", 2000), option("c", "Pack of 30", price))]).length;
    expect([third(12000), third(12100)]).toEqual([0, 1]);
    // no packs in the names: only a wildly different one, not a full set at 20 times the usual
    const pens = (dear: number) => looksWrong([product(option("a", "Black", 450), option("b", "Blue", 450), option("c", "Green", 450), option("d", "Full set", dear))]);
    expect([pens(9000), pens(45000).map((w) => w.why)]).toEqual([[], ["£450.00, when £4.50 is usual for this product."]]);
    expect(looksWrong([product(option("x", "", 500), option("y", "", null))])).toEqual([]);
    // the dear one is named, and the right prices beside it aren't
    expect(looksWrong([product(option("a", "Pack of 1", 50000), option("b", "Pack of 5", 600), option("c", "Pack of 10", 1100), option("d", "Pack of 20", 2000))]).map((w) => [w.option.id, w.why])).toEqual([["a", "Costs more than the pack of 20 of the same kind, which is £20.00."]]);
    expect(looksWrong([product(option("a", "Pack of 10", 70000), ...["Red", "Blue", "Green", "Grey"].map((c) => option(c, c, 140)))]).map((w) => [w.option.id, w.why])).toEqual([["a", "£700.00, when £1.40 is usual for this product."]]);
    expect(looksWrong([product(option("a", "Pack of 120", 2400), ...["Red", "Blue", "Green", "Grey"].map((c) => option(c, c, 25)))])).toEqual([]);          // a fair big pack
  });

  it("lists losses first, then low margins, and only where everything is known", () => {
    const p = product(option("loss", "", 240), option("low", "", 600), option("good", "", 600), option("novat", "", 600, { vat: null }), option("nocost", "", 600));
    const data = pricing({ costs: { loss: cost(250), low: cost(400), good: cost(200), novat: cost(400) }, sold: { low: { units: 9, pence: 5400, profit: 900 }, nocost: { units: 2, pence: 1200, profit: null }, good: { units: 1, pence: 600, profit: 300 } } });
    expect(lowProfit([p], data).map((x) => x.option.id)).toEqual(["loss", "low"]);
    expect(lowProfit([p], { ...data, target_bp: 1000 }).map((x) => x.option.id)).toEqual(["loss"]);
    expect(needsCost([p], data).map((x) => x.option.id)).toEqual(["nocost"]);
  });
});
