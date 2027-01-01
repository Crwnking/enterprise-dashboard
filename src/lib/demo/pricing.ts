/** Made-up costs, sales and planned prices for the Pricing page. */
import { addDays, londonToday } from "../home";
import type { Panel, Pricing, Row } from "../pricing";
import { shelf } from "./catalogue";
import { pretending } from "./choice";
import { costsNow } from "./purchasing";

let made: Pricing | null = null;
function start(): Pricing {
  const options = shelf().products.flatMap((p) => p.options), empty = pretending() === "empty";
  return {
    target_bp: 4000, plans: [],
    sold: empty ? {} : Object.fromEntries(options.map((o, i) => [o.id, { units: (i * 11) % 37, pence: ((i * 11) % 37) * (o.price ?? 0), profit: null }])),
    costs: empty ? {} : Object.fromEntries(options.filter((o, i) => o.price && i % 4 !== 1).map((o, i) => [o.id, { cost: Math.round(o.price! * [0.35, 0.44, 0.56, 0.41, 0.91][i % 5]!), since: addDays(londonToday(), -60), supplier: i % 2 ? "Example Wholesale" : "Sample Trade Supplies" }])),
  };
}
const now = () => (made ??= start());

/** A cost from a delivery booked in under Purchasing is the one that counts. */
export const samplePricing = (): Pricing => ({ ...now(), costs: { ...now().costs, ...Object.fromEntries(costsNow()) } });
export const pricePanel = (): Panel => ({ link: null, sold_at: pretending() === "empty" ? [] : [
  { pence: 850, units: 12, first: addDays(londonToday(), -300), last: addDays(londonToday(), -9) }, { pence: 795, units: 5, first: addDays(londonToday(), -520), last: addDays(londonToday(), -330) }] });
export function planPrice({ product, option }: Row, to: number, reason: string) {
  const data = now();
  data.plans = [{ id: `plan-${option.id}-${to}`, option: option.id, title: `${product.title}${option.title ? `, ${option.title}` : ""}`, from: option.price ?? 0, to, reason: reason || null, status: "approved", at: new Date().toISOString(), by: null, now: option.price, link: null },
    ...data.plans.filter((p) => p.option !== option.id)];
}
export const approvePrice = (id: string) => { const data = now(); data.plans = data.plans.map((p) => (p.id === id ? { ...p, status: "approved" } : p)); };
export const dropPrice = (id: string) => { const data = now(); data.plans = data.plans.filter((p) => p.id !== id); };
export const setTarget = (bp: number) => { now().target_bp = bp; };
