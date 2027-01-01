/**
 * The categories products are sorted into, in two levels: department, then category. Change these to suit your shop.
 *
 * Codes are kept with each product and names are only shown, so a name can change without touching a single product.
 * The first two digits of a category's code are its department. "0000" means nobody has chosen one yet, and the app
 * looks for that code, so keep it.
 */
export interface Department {
  /** 2 digits */
  code: string;
  name: string;
}

export interface Category {
  /** 4 digits; the first 2 are the department's */
  code: string;
  name: string;
}

export const DEPARTMENTS: readonly Department[] = [
  { code: "11", name: "Plants & Growing" },
  { code: "14", name: "Garden Tools" },
  { code: "17", name: "Outdoor Living" },
  { code: "24", name: "Table & Glassware" },
  { code: "27", name: "Comfort & Light" },
  { code: "31", name: "Storage & Cleaning" },
  { code: "42", name: "Paper & Cards" },
  { code: "46", name: "Pens & Desk" },
  { code: "73", name: "Cafe" },
  { code: "91", name: "Services & Gift Cards" },
  { code: "00", name: "No category" },
];

export const CATEGORIES: readonly Category[] = [
  { code: "1110", name: "Seeds & Bulbs" },
  { code: "1120", name: "Pots & Planters" },
  { code: "1130", name: "Compost & Feed" },
  { code: "1140", name: "House Plants" },
  { code: "1410", name: "Hand Tools" },
  { code: "1420", name: "Watering" },
  { code: "1430", name: "Gloves & Kneelers" },
  { code: "1710", name: "Bird Care" },
  { code: "1720", name: "Lanterns" },
  { code: "1730", name: "Garden Seating" },
  { code: "2410", name: "Mugs & Cups" },
  { code: "2420", name: "Glasses & Jugs" },
  { code: "2430", name: "Table Linen" },
  { code: "2710", name: "Cushions & Throws" },
  { code: "2720", name: "Lamps & Shades" },
  { code: "2730", name: "Frames & Mirrors" },
  { code: "3110", name: "Baskets & Crates" },
  { code: "3120", name: "Brushes & Cloths" },
  { code: "3130", name: "Hooks & Rails" },
  { code: "4210", name: "Notebooks" },
  { code: "4220", name: "Greeting Cards" },
  { code: "4230", name: "Gift Wrap" },
  { code: "4610", name: "Pens & Pencils" },
  { code: "4620", name: "Inks & Markers" },
  { code: "4630", name: "Desk Tidies" },
  { code: "4640", name: "Diaries & Planners" },
  { code: "7310", name: "Hot Drinks" },
  { code: "7320", name: "Cold Drinks" },
  { code: "7330", name: "Light Lunches" },
  { code: "9110", name: "Delivery & Fees" },
  { code: "9120", name: "Gift Cards" },
  { code: "0000", name: "Not chosen yet" },
];

const categoryByCode = new Map(CATEGORIES.map((c) => [c.code, c]));
const departmentByCode = new Map(DEPARTMENTS.map((d) => [d.code, d]));

export function getCategory(code: string): Category {
  const c = categoryByCode.get(code);
  if (!c) throw new Error(`Unknown category code: ${code}`);
  return c;
}

export function departmentOf(categoryCode: string): Department {
  const d = departmentByCode.get(categoryCode.slice(0, 2));
  if (!d) throw new Error(`No department for category code: ${categoryCode}`);
  return d;
}

/** "Plants & Growing › Pots & Planters" */
export function categoryPath(code: string): string {
  return `${departmentOf(code).name} › ${getCategory(code).name}`;
}
