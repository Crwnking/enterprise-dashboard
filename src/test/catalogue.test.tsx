import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { App } from "../App";
import { needsReorder, stockCounts, stockState, type Option } from "../lib/catalogue";
import { sampleCatalogue } from "../lib/demo/catalogue";
import { sampleHome } from "../lib/demo/home";

const option = (o: Partial<Option>): Option => ({ id: "a", title: "", sku: "", price: 100, vat: null, vatNote: null, vatConfirmed: false, tracked: true, min: null,
  onHand: 5, barcodes: [], sold: 0, counted: null, ...o });

describe("stock rules", () => {
  it("never calls an uncounted item out of stock", () => {
    expect(stockState(option({ onHand: null }))).toBe("not_counted");
    expect(stockState(option({ onHand: 0 }))).toBe("out");
    expect(stockState(option({ onHand: -2 }))).toBe("out");
    expect(stockState(option({ onHand: 0, tracked: false }))).toBe("untracked");
  });
  it("is low at or under its own minimum, and only when it has one", () => {
    expect(stockState(option({ onHand: 3, min: 3 }))).toBe("low");
    expect(stockState(option({ onHand: 4, min: 3 }))).toBe("ok");
    expect(stockState(option({ onHand: 1 }))).toBe("ok");
  });
  it("only suggests reordering what has sold", () => {
    expect(needsReorder(option({ onHand: 0 }))).toBe(false);
    expect(needsReorder(option({ onHand: 0, sold: 1 }))).toBe(true);
    expect(needsReorder(option({ onHand: 1, sold: 1 }))).toBe(false);
    expect(needsReorder(option({ onHand: null, sold: 1 }))).toBe(false);
  });
  it("gives Home and Stock the same sample counts", () => {
    expect(sampleHome("2026-12-23").stock).toEqual(stockCounts(sampleCatalogue().products));
  });
});

describe("Stock, Products and Sync in the demo", () => {
  afterEach(() => window.history.pushState({}, "", "/"));
  const at = (path: string) => { window.history.pushState({}, "", path); render(<App />); return within(screen.getByRole("main")); };
  const chip = (main: ReturnType<typeof within>, name: string) => Number(main.getByRole("button", { name: new RegExp(`^${name} \\d`) }).textContent!.replace(/\D/g, ""));

  const list = (main: ReturnType<typeof within>, name = "List of items") => within(main.getByRole("list", { name }));
  const CLASHES = "Stock numbers that don't match";

  it("opens a filter from the address, with counts that match Home", async () => {
    const main = at("/stock?show=out");
    const want = stockCounts(sampleCatalogue().products);
    await main.findByRole("heading", { name: "Stock" });
    expect([chip(main, "All"), chip(main, "Out"), chip(main, "Low"), chip(main, "To order")]).toEqual([want.tracked, want.out, want.low, want.reorder]);
    expect(main.getByRole("button", { name: /^Out/ }).getAttribute("aria-pressed")).toBe("true");
    expect(list(main).getAllByRole("listitem")).toHaveLength(want.out);
  });

  it("finds an item by its code, saves a count and says the website is unchanged", async () => {
    const main = at("/stock");
    fireEvent.change(await main.findByRole("searchbox"), { target: { value: "ex1010" } });
    fireEvent.click(list(main).getByRole("button", { expanded: false }));
    const box = main.getByRole("textbox", { name: /Counted it/ });
    const save = main.getByRole("button", { name: "Save count" }) as HTMLButtonElement;
    for (const bad of ["", "-1", "2.5", "abc"]) { fireEvent.change(box, { target: { value: bad } }); expect(save.disabled).toBe(true); }
    fireEvent.change(box, { target: { value: "99999999" } });
    expect(main.getByText(/too many/)).toBeTruthy();
    fireEvent.change(box, { target: { value: "42" } });
    fireEvent.click(save);
    expect(await main.findByText(/Saved: 42, was 7\. This doesn't change the website\. If it's sold online, set its stock there to 42 too/)).toBeTruthy();
    expect(main.getByRole("button", { expanded: true }).textContent).toContain("42");
  });

  it("shows a product's options, and its VAT as still to confirm, with the reason", async () => {
    const main = at("/products?show=vat");
    await main.findByRole("heading", { name: "Products" });
    fireEvent.click(main.getAllByRole("button", { expanded: false })[0]!);
    expect(main.getByText(/^(0|20)%, to confirm\. \w/)).toBeTruthy();
    expect(main.getByRole("table")).toBeTruthy();
  });

  it("says whether each side is connected and groups the import problems", async () => {
    const main = at("/sync");
    expect(await main.findAllByText("Connected")).toHaveLength(2);
    expect(main.getByText("Barcodes that can't be scanned").parentElement!.textContent).toContain("2");
    expect(main.queryByText("Sales and refunds to check")).toBeNull();
    expect(main.getByText(/is also on Water jug, 1 litre/)).toBeTruthy();
    expect(await main.findByText("Nest box")).toBeTruthy();
    expect(main.queryByText(/number demo-[123]/)).toBeNull();
  });

  it("every job on Home opens a page that lists that many", async () => {
    const { todo } = sampleHome("2026-12-23");
    let main = at("/products");
    await main.findByRole("heading", { name: "Products" });
    expect([chip(main, "No VAT rate"), chip(main, "No category")]).toEqual([todo.vat_unknown, todo.uncategorised]);
    cleanup();
    main = at("/stock");
    await main.findByRole("heading", { name: "Stock" });
    expect(list(main, CLASHES).getAllByRole("listitem")).toHaveLength(todo.stock_clashes);
    cleanup();
    main = at("/sync");
    const waiting = (await main.findByRole("heading", { name: "Waiting for your yes" })).parentElement!;
    expect(within(waiting).getAllByRole("listitem")).toHaveLength(todo.pending_changes);
    expect(main.getByText("Barcodes on two items").parentElement!.textContent).toContain(String(todo.barcode_clashes));
  });

  it("settles a mismatch where it is listed, always showing today's number", async () => {
    const main = at("/stock");
    await main.findByRole("heading", { name: CLASHES });
    const card = list(main, CLASHES);
    fireEvent.click(card.getByRole("button"));
    expect(card.getByText(/^First count it/)).toBeTruthy();
    const save = async (n: string) => {
      fireEvent.change(card.getByRole("textbox"), { target: { value: n } });
      fireEvent.click(card.getByRole("button", { name: "Save count" }));
      await card.findByText(new RegExp(`Saved: ${n}`));
      await new Promise((r) => setTimeout(r, 5));
    };
    await save("10");
    expect(card.getByText(/Here 10, website 7/)).toBeTruthy();
    expect(card.getByText(/^Now open this product on the website and set its stock to/).textContent).toContain("to 10.");
    await save("7");
    expect(card.getByText(/^Both say/).textContent).toContain("Both say 7 now");
  });

  it("Back closes an open item and stays on the page, however many were opened", async () => {
    const main = at("/stock?show=low");
    await main.findByRole("heading", { name: "Stock" });
    const rows = list(main).getAllByRole("button");
    fireEvent.click(rows[1]!);
    fireEvent.click(rows[3]!);
    expect(main.getByRole("button", { expanded: true })).toBe(rows[3]);
    window.history.back();
    await waitFor(() => expect(main.queryByRole("button", { expanded: true })).toBeNull());
    expect(window.location.pathname + window.location.search).toBe("/stock?show=low");
  });

  it("pressing close twice goes back once, and a later press still works", async () => {
    const main = at("/stock?show=low");
    await main.findByRole("heading", { name: "Stock" });
    const row = list(main).getAllByRole("button")[1]!;
    fireEvent.click(row);
    const went = vi.spyOn(window.history, "go").mockImplementation(() => {});      // a Back that is slow to happen
    fireEvent.click(row); fireEvent.click(row);
    expect(went).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, 600));
    fireEvent.click(row);
    expect(went).toHaveBeenCalledTimes(2);
    went.mockRestore();
  });

  it("a reload with an item open far down the list still shows it", async () => {
    const all = sampleCatalogue().products.flatMap((p) => p.options);
    expect(all.length).toBeGreaterThan(50);
    const main = at(`/stock?item=${all.at(-1)!.id}`);
    await main.findByRole("heading", { name: "Stock" });
    expect(main.getByRole("button", { expanded: true })).toBeTruthy();
    fireEvent.click(main.getByRole("button", { expanded: true }));   // opened from the address, so there is nothing to go back to
    expect(window.location.search).toBe("");
  });
});
