/** Reading and checking barcodes. Nothing here guesses: a code that can't be proved right is kept as it was typed. */

/** GS1 check digit, used by EAN-8, UPC-A, EAN-13 and GTIN-14. */
export function gs1Valid(digits: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(digits)) return false;
  const total = [...digits.slice(0, -1)].reverse().reduce((sum, d, i) => sum + Number(d) * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (total % 10)) % 10 === Number(digits.at(-1));
}

/**
 * Cleans a barcode. "5.01234E+12" is one a spreadsheet has rounded: the real digits are gone, so it is reported, not
 * guessed. Other codes that aren't GS1 are kept as CODE128, because shops print their own.
 */
export function readBarcode(raw: string): { value: string; symbology: string; valid: boolean } {
  // Two kinds of damage can be undone, because the check digit proves the answer: spaces inside the number,
  // and a leading zero dropped by a spreadsheet.
  const digits = raw.replace(/[\s-]/g, "");
  const value = gs1Valid(digits) ? digits : /^\d{11}$/.test(digits) && gs1Valid(`0${digits}`) ? `0${digits}` : raw.trim();
  const symbology = gs1Valid(value) ? ({ 8: "EAN8", 12: "UPCA", 13: "EAN13", 14: "GTIN14" }[value.length] ?? "CODE128") : "CODE128";
  return { value, symbology, valid: /^[0-9A-Za-z-]{4,64}$/.test(value) };
}
