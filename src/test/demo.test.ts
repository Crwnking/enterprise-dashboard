/** What is saved in the demo changes the demo, everywhere it shows, and nothing leaves the device. */
import { expect, it, vi } from "vitest";
import { savedDraft, saveDraft } from "../lib/draft";
import { addDays, londonToday } from "../lib/home";
import { newDraft } from "../lib/purchasing";
import { fromLondon } from "../lib/demo/sales";
import { source } from "../lib/source";

const options = async () => (await source.catalogue()).products.flatMap((p) => p.options.map((option) => ({ product: p, option })));
const one = async (id: string) => (await options()).find((x) => x.option.id === id)!;

it("keeps a count, and Home counts it too", async () => {
  const before = (await source.home()).stock;
  await source.saveCount("p2-0", null, 50, "key");            // was out of stock
  expect((await one("p2-0")).option.onHand).toBe(50);
  expect((await source.home()).stock.out).toBe(before.out - 1);
});

it("puts a delivery into stock once, and its cost on Pricing, and undoing takes both back", async () => {
  const was = (await one("p3-0")).option.onHand!, cost = (await source.pricing()).costs["p3-0"];
  const draft = { ...newDraft(), supplier: "Example Wholesale", lines: [{ key: "a", option: "p3-0", packs: "2", size: "10", price: "30", vat: null }] };
  expect(await source.saveDelivery(draft, (await source.catalogue()).products)).toMatchObject({ items: 20, undone: false, stock: { added: 1 } });
  expect((await one("p3-0")).option.onHand).toBe(was + 20);
  expect((await source.pricing()).costs["p3-0"]!.cost).toBe(300);
  for (let i = 0; i < 2; i++) expect((await source.undoDelivery(draft.id)).undone).toBe(true);
  expect((await one("p3-0")).option.onHand).toBe(was);
  expect((await source.pricing()).costs["p3-0"]).toEqual(cost);
});

it("books the same draft in once, however often it is sent", async () => {
  const draft = { ...newDraft(), supplier: "Example Wholesale", lines: [{ key: "a", option: "p6-0", packs: "1", size: "4", price: "20", vat: null }] }, was = (await one("p6-0")).option.onHand!, { count } = await source.purchasing(50);
  for (let i = 0; i < 2; i++) await source.saveDelivery(draft, (await source.catalogue()).products);
  expect([(await one("p6-0")).option.onHand, (await source.purchasing(50)).count]).toEqual([was + 4, count + 1]);
});

it("plans a price without changing the one it sells at, and forgets it when it is dropped", async () => {
  const row = await one("p0-0"), from = row.option.price;
  await source.planPrice(row, 499, "");
  const [plan] = (await source.pricing()).plans;
  expect([plan!.to, (await one("p0-0")).option.price]).toEqual([499, from]);
  await source.dropPrice(plan!.id);
  expect((await source.pricing()).plans).toEqual([]);
});

it("never asks the network for anything", async () => {
  const fetched = vi.spyOn(globalThis, "fetch");
  await Promise.all([source.home(), source.catalogue(), source.pricing(), source.purchasing(50), source.sync(), source.setStockSharing(true), source.closeIssue(4)]);
  const { issues, sharing } = await source.sync();
  expect([issues.some((i) => i.id === 4), sharing!.enabled, fetched.mock.calls.length]).toEqual([false, true, 0]);
});
it("gives a sale the time a London clock showed, in winter and in summer", () => {
  expect(fromLondon("2026-12-09", 10, 30)).toBe("2026-12-09T10:30:00.000Z");
  expect(fromLondon("2026-07-09", 10, 30)).toBe("2026-07-09T09:30:00.000Z");
});
it("says the same about the website after a count as the Sync page does", async () => {
  for (const on of [true, false]) {
    await source.setStockSharing(on);
    expect((await source.sync()).sharing?.enabled).toBe(on);
    expect((await source.saveCount("p0-0", "demo", 4, "k")).sent).toBe(on);
  }
});

const bring = async (id: string, option: string, day: string) => source.saveDelivery({ ...newDraft(), id, day, supplier: "Example Wholesale", lines: [{ key: "a", option, packs: "1", size: "20", price: "5", vat: 2000 }] }, (await source.catalogue()).products);
it("adds nothing for a delivery that came before the last count, or for something whose stock isn't tracked", async () => {
  await source.saveCount("p12-0", null, 30, "key");
  expect((await bring("early", "p12-0", addDays(londonToday(), -7))).stock).toEqual({ counted_since: 1 });
  expect((await one("p12-0")).option.onHand).toBe(30);
  const tea = (await options()).find((x) => !x.option.tracked)!.option;
  expect((await bring("tea", tea.id, londonToday())).stock).toEqual({ not_tracked: 1 });
  expect((await one(tea.id)).option.onHand).toBe(tea.onHand);
});
it("leaves a count made since alone when a delivery is undone", async () => {
  const id = (await options()).find((x) => x.option.tracked && x.option.onHand !== null && !x.option.counted)!.option.id;
  expect((await bring("mistake", id, londonToday())).stock).toEqual({ added: 1 });
  await source.saveCount(id, null, 25, "key");
  await source.undoDelivery("mistake");
  expect((await one(id)).option.onHand).toBe(25);
});
it("drops a damaged half-typed delivery, and keeps a whole one", () => {
  const whole = { ...newDraft(), supplier: "Example Wholesale", lines: [{ key: "a", option: "p3-0", packs: "2", size: "", price: "3.", vat: null }] };
  saveDraft(whole);
  expect(savedDraft()).toEqual(whole);
  for (const bad of ["{", "[]", "{}", '{"lines":[]}', JSON.stringify({ ...whole, lines: [null] }), JSON.stringify({ ...whole, counted: null }), JSON.stringify({ ...whole, supplier: 5 })]) {
    localStorage.setItem("enterprise-dashboard.delivery", bad);
    expect(savedDraft(), bad).toBeNull();
  }
});
