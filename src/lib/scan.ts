/** Which product a barcode belongs to. It never guesses: no match and two matches are both answers. */
import { gs1Valid, readBarcode } from "./barcode";
import type { Option, Product } from "./catalogue";
import { nameOf } from "./purchasing";

export interface Pick { product: Product; option: Option; hay: string }

export const picksOf = (products: Product[] | undefined): [string, Pick][] => (products ?? []).flatMap((product) => product.options.map((option): [string, Pick] => [option.id, {
  product, option, hay: `${nameOf(product, option)} ${product.brand} ${option.sku} ${option.barcodes.join(" ")}`.toLowerCase() }]));

/** Typed or scanned as a code, not as a name: one word with a number in it. */
export const looksLikeCode = (typed: string) => /^\S*\d\S*$/.test(typed.trim()) || gs1Valid(readBarcode(typed).value);

/** The same packet is 12 digits to one scanner and 13 to another, with a 0 in front, so shop barcodes are compared at full length. */
function sameAs(code: string): string {
  const { value } = readBarcode(code);
  return gs1Valid(value) ? value.padStart(14, "0") : value.toUpperCase();
}

/** Worked out once for each item: with thousands of them, doing it on every key is slow on a phone. */
const worked = new WeakMap<Pick, string[]>();
function codesOf(p: Pick): string[] {
  let codes = worked.get(p);
  if (!codes) worked.set(p, codes = p.option.barcodes.map(sameAs));
  return codes;
}

/** Everything with exactly this barcode or, if there is none, exactly this product code. */
export function withCode(picks: Iterable<Pick>, typed: string): Pick[] {
  if (!typed.trim()) return [];
  const all = [...picks], code = sameAs(typed), sku = typed.trim().toUpperCase();
  const hit = all.filter((p) => codesOf(p).includes(code));
  return hit.length ? hit : all.filter((p) => p.option.sku.toUpperCase() === sku);
}
