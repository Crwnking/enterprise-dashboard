/** The spreadsheet file. Its parts, amounts, days and awkward text. */
import { describe, expect, it } from "vitest";
import { workbook } from "../lib/xlsx";

const book = () => workbook([
  { name: "Sales: week 51/52", widths: [30, 12], rows: [[{ bold: "Channel" }, { bold: "Sales" }], ["Shop", { pence: 123456 }], ["Refund", { pence: -5 }], ["Day", { day: "2026-12-25" }], ["Count", 7], [null, "x"]] },
  { name: "sales  week 51 52", widths: [40], rows: [["=1+1"], ["Tom & \"Jo\" <b>'s</b>"], ["Żółty 🌿 \u0007\ud800 end"], [" spaces "], Array.from({ length: 28 }, (_, i) => i)] }]);

describe("the spreadsheet", () => {
  const text = new TextDecoder("latin1").decode(book()), utf8 = new TextDecoder().decode(book());
  it("holds pounds and days as numbers, and names as text, never formulas", () => {
    expect(text).toContain('<c r="B2" s="2"><v>1234.56</v></c>');
    expect(text).toContain('<c r="B3" s="2"><v>-0.05</v></c>');
    expect(text).toContain('<c r="B4" s="3"><v>46381</v></c>');
    expect(text).toContain('<t xml:space="preserve">=1+1</t>');
    expect(text).not.toContain("<f>");
    expect(text).toContain('r="AB5"');
  });
  it("survives awkward text and sheet names", () => {
    expect(utf8).toContain("Tom &amp; &quot;Jo&quot; &lt;b&gt;'s&lt;/b&gt;");
    expect(utf8).toContain("Żółty 🌿  end");
    expect([...utf8.matchAll(/<sheet name="([^"]*)"/g)].map((m) => m[1])).toEqual(["Sales  week 51 52", "sales  week 51 52 2"]);
  });
});
