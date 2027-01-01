/**
 * Money maths for UK retail. All amounts are integer pence; VAT rates are basis points
 * (2000 = 20%, 500 = 5%, 0 = zero-rated). Margins are worked out on NET (ex-VAT) figures, and an
 * unknown cost or VAT rate gives "unknown", never a guess.
 */

export type Pence = number;
export type BasisPoints = number;

function assertPence(n: number, name: string) {
  if (!Number.isInteger(n)) throw new Error(`${name} must be whole pence, got ${n}`);
}

/** Net amount inside a VAT-inclusive gross amount, rounded to the nearest penny. */
export function netFromGross(gross: Pence, vatBp: BasisPoints): Pence {
  assertPence(gross, "gross");
  if (vatBp < 0 || vatBp > 10000) throw new Error(`VAT rate out of range: ${vatBp}`);
  return Math.round((gross * 10000) / (10000 + vatBp));
}

export function vatInGross(gross: Pence, vatBp: BasisPoints): Pence {
  return gross - netFromGross(gross, vatBp);
}

/** Net value of an order line after all discounts. */
export function lineNet(opts: { totalPence: Pence; taxPence: Pence; pricesIncludeTax: boolean }): Pence {
  assertPence(opts.totalPence, "totalPence");
  assertPence(opts.taxPence, "taxPence");
  return opts.pricesIncludeTax ? opts.totalPence - opts.taxPence : opts.totalPence;
}

export interface MarginResult {
  profitPence: Pence;
  /** Gross margin as basis points of net revenue (4000 = 40%). */
  marginBp: BasisPoints;
}

/**
 * Gross profit and margin per unit. Returns null when anything needed is unknown, so the
 * dashboard shows "cost unknown" instead of a false 100% margin.
 */
export function unitMargin(opts: {
  pricePence: Pence | null;
  priceIncludesVat: boolean;
  vatBp: BasisPoints | null;
  costPence: Pence | null;
  costIncludesVat: boolean;
}): MarginResult | null {
  const { pricePence, costPence, vatBp } = opts;
  if (pricePence == null || costPence == null) return null;
  if ((opts.priceIncludesVat || opts.costIncludesVat) && vatBp == null) return null;
  const netPrice = opts.priceIncludesVat ? netFromGross(pricePence, vatBp!) : pricePence;
  // Input VAT on stock is reclaimable for a VAT-registered business, so cost is compared net.
  const netCost = opts.costIncludesVat ? netFromGross(costPence, vatBp!) : costPence;
  if (netPrice <= 0) return null;
  const profit = netPrice - netCost;
  return { profitPence: profit, marginBp: Math.round((profit * 10000) / netPrice) };
}

/** "£6.00" style formatting for UK pence. */
export function formatGBP(p: Pence): string {
  const sign = p < 0 ? "-" : "";
  const abs = Math.abs(p);
  return `${sign}£${Math.floor(abs / 100).toLocaleString("en-GB")}.${String(abs % 100).padStart(2, "0")}`;
}
