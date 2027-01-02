/** Faults found in the January 2027 review. All data is made up. */
import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { App } from "../App";
import { clearCopies } from "../lib/copies";
import { saveDraft, savedDraft } from "../lib/draft";
import { newDraft } from "../lib/purchasing";
import { finished } from "../lib/report";
import { FIRST_DAY } from "../lib/sales";
import { source } from "../lib/source";
import { departmentOf, getCategory } from "../lib/taxonomy";

beforeEach(() => { localStorage.clear(); window.history.replaceState(null, "", "/"); });

describe("finished weeks and months", () => {
  it.each(["week", "month"] as const)("lists each %s once and stops at the first day of the records", (by) => {
    const all = finished(by, 5000).map((s) => s.from);
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBeLessThan(5000);
    expect(all.every((d) => d >= FIRST_DAY)).toBe(true);
  });
  it("finds none before the records began", () => { expect(finished("week", 1, FIRST_DAY)).toEqual([]); });
});

it("names a category it doesn't know instead of stopping the page", () => {
  expect(getCategory("zzzz").name).toBe("Unknown category");
  expect(departmentOf("zzzz").name).toBe("Unknown");
});

it("forgets a half-typed delivery and unsaved counts when a person's things are cleared", () => {
  saveDraft({ ...newDraft(), supplier: "TEST" });
  localStorage.setItem("enterprise-dashboard.counts", JSON.stringify({ lost: [{ id: "a", name: "TEST", qty: 1, typed: true }], typing: {} }));
  localStorage.setItem("enterprise-dashboard.prefs", "{}");
  clearCopies();
  expect(savedDraft()).toBeNull();
  expect(Object.keys(localStorage)).toEqual(["enterprise-dashboard.prefs"]);
});

it("stays open when the delivery day is cleared while it asks about a count", async () => {
  const o = (await source.catalogue()).products.flatMap((p) => p.options).find((x) => x.tracked)!;
  saveDraft({ ...newDraft(), supplier: "TEST", lines: [{ key: "k", option: o.id, packs: "1", size: "1", price: "1.00", vat: 2000 }], counted: { [o.id]: false } });
  window.history.replaceState(null, "", "/purchasing/new");
  render(<App />);
  await screen.findByRole("group", { name: /^Your count of/ });
  fireEvent.change(screen.getByLabelText("Day it came"), { target: { value: "" } });
  expect(screen.queryByRole("group", { name: /^Your count of/ })).toBeNull();
  expect(screen.getByRole("button", { name: "Save delivery" })).toBeTruthy();
});
