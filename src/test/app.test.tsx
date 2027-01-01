import { describe, expect, it } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { App } from "../App";
import { SECTIONS } from "../lib/nav";

describe("the app", () => {
  it("opens on Home, says its numbers are made up, and shows every widget", async () => {
    render(<App />);
    expect(screen.getByText(/made-up numbers/i)).toBeTruthy();
    expect(await screen.findByRole("heading", { name: /Today's sales/ })).toBeTruthy();
    const main = within(screen.getByRole("main"));
    for (const t of ["This week", "Gross profit", "Stock", "Items to order", "Sync status", "Year so far",
                     "Things to do", "Top items this week"])
      expect(main.getByRole("heading", { name: t })).toBeTruthy();
  });

  it.each([...SECTIONS.map((s) => [s.path, s.label]), ["/purchasing/new", "Book in a delivery"]])("says on %s that its numbers are made up and nothing is sent", async (path, title) => {
    window.history.replaceState(null, "", path);
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: path === "/" ? /^Good (morning|afternoon|evening)$/ : title })).toBeTruthy();
    expect(screen.getByText(/made-up numbers\. Nothing you save is sent anywhere/)).toBeTruthy();
    window.history.replaceState(null, "", "/");
  });

  it("marks More on a phone for the pages that sit under it", async () => {
    window.history.replaceState(null, "", "/settings");
    render(<App />);
    const under = () => [...document.querySelectorAll(".tab")].filter((t) => t.matches('[aria-current="page"], [data-under]')).map((t) => t.textContent);
    await screen.findByRole("heading", { name: "Settings" });
    expect(under()).toEqual(["More"]);
    fireEvent.click(document.querySelector('.tab[href="/stock"]')!);
    expect(under()).toEqual(["Stock"]);
    window.history.replaceState(null, "", "/");
  });

  it("hides a widget in edit mode and can put it back", async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Edit home" }));
    fireEvent.click(screen.getByRole("button", { name: "Hide Sync status" }));
    expect(screen.queryByRole("heading", { name: "Sync status" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Sync status/ }));
    expect(screen.getByRole("heading", { name: "Sync status" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reset layout" }));
  });
});
