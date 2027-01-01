import { describe, expect, it } from "vitest";
import { gs1Valid, readBarcode } from "../lib/barcode";
import { sampleCatalogue } from "../lib/demo/catalogue";

// Numbers starting with 2 are for use inside a shop, so none of these is on a real packet.
describe("the check digit", () => {
  it("accepts each length that has one", () => {
    for (const code of ["20000011", "200000000011", "2000000000015", "20000000000011"]) expect(gs1Valid(code), code).toBe(true);
  });
  it("refuses one wrong digit, two swapped, another length and anything that isn't a number", () => {
    for (const code of ["2000000000016", "2000000000051", "20000000000", "2000001", "20000000000011000", "20000000000a5", ""]) expect(gs1Valid(code), code).toBe(false);
  });
});

describe("reading a barcode", () => {
  it("names the kind by its length", () => {
    expect(["20000011", "200000000011", "2000000000015", "20000000000011"].map((c) => readBarcode(c).symbology)).toEqual(["EAN8", "UPCA", "EAN13", "GTIN14"]);
  });
  it("takes out spaces and dashes when the check digit proves the rest", () => {
    expect(readBarcode(" 2 000000-000015 ")).toEqual({ value: "2000000000015", symbology: "EAN13", valid: true });
  });
  it("puts back a leading zero a spreadsheet dropped, and only when that makes it right", () => {
    expect(readBarcode("20000000015")).toEqual({ value: "020000000015", symbology: "UPCA", valid: true });
    expect(readBarcode("20000000016")).toEqual({ value: "20000000016", symbology: "CODE128", valid: true });
  });
  it("keeps a shop's own code as it is", () => {
    expect(readBarcode("  EX-1000 ")).toEqual({ value: "EX-1000", symbology: "CODE128", valid: true });
  });
  it("reports a rounded, empty, short or spaced code and never guesses", () => {
    for (const code of ["2.0E+12", "", "abc", "blue one"]) expect(readBarcode(code), code).toEqual({ value: code, symbology: "CODE128", valid: false });
  });
});

it("gives the demo's products only barcodes that are right, and that no real product has", () => {
  const all = sampleCatalogue().products.flatMap((p) => p.options).flatMap((o) => o.barcodes);
  expect(all.length).toBeGreaterThan(20);
  expect(new Set(all).size).toBe(all.length);
  expect(all.filter((c) => !gs1Valid(c) || !c.startsWith("20"))).toEqual([]);
});
