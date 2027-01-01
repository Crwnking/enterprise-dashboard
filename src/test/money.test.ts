import { describe, expect, it } from "vitest";
import { formatGBP, lineNet, netFromGross, unitMargin, vatInGross } from "../lib/money";

describe("VAT", () => {
  it("splits a VAT-inclusive price", () => {
    expect(netFromGross(600, 2000)).toBe(500);
    expect(vatInGross(600, 2000)).toBe(100);
    expect(netFromGross(600, 0)).toBe(600);     // zero-rated
    expect(netFromGross(475, 2000)).toBe(396);  // £4.75: 395.83 → 396
  });

  it("rejects fractions of a penny and impossible rates", () => {
    expect(() => netFromGross(1.5, 2000)).toThrow(/whole pence/);
    expect(() => netFromGross(100, 20000)).toThrow(/out of range/);
  });

  it("works out line net after discounts", () => {
    expect(lineNet({ totalPence: 1200, taxPence: 200, pricesIncludeTax: true })).toBe(1000);
    expect(lineNet({ totalPence: 1000, taxPence: 200, pricesIncludeTax: false })).toBe(1000);
  });
});

describe("margin", () => {
  it("uses net figures: £6.00 inc. VAT with £3.00 net cost is 40%, not 50%", () => {
    expect(unitMargin({ pricePence: 600, priceIncludesVat: true, vatBp: 2000, costPence: 300, costIncludesVat: false }))
      .toEqual({ profitPence: 200, marginBp: 4000 });
  });

  it("returns unknown (null) when cost or VAT rate is unknown", () => {
    expect(unitMargin({ pricePence: 600, priceIncludesVat: true, vatBp: 2000, costPence: null, costIncludesVat: false })).toBeNull();
    expect(unitMargin({ pricePence: 600, priceIncludesVat: true, vatBp: null, costPence: 300, costIncludesVat: false })).toBeNull();
    expect(unitMargin({ pricePence: null, priceIncludesVat: true, vatBp: 2000, costPence: 300, costIncludesVat: false })).toBeNull();
  });

  it("shows a loss as a negative margin", () => {
    expect(unitMargin({ pricePence: 240, priceIncludesVat: true, vatBp: 2000, costPence: 250, costIncludesVat: false }))
      .toEqual({ profitPence: -50, marginBp: -2500 });
  });
});

describe("formatting", () => {
  it("formats pence as pounds", () => {
    expect(formatGBP(600)).toBe("£6.00");
    expect(formatGBP(123456)).toBe("£1,234.56");
    expect(formatGBP(-5)).toBe("-£0.05");
  });
});
