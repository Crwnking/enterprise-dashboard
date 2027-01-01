/** "Back to sales" goes back once, however quickly it is pressed again. */
import { expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { App } from "../App";

it("pressing Back to sales twice goes back once, and a later press still works", async () => {
  window.history.pushState({}, "", "/sales");
  render(<App />);
  fireEvent.click(await waitFor(() => { const a = document.querySelector<HTMLAnchorElement>('main a[href*="see="]'); expect(a).toBeTruthy(); return a!; }));
  const back = await within(screen.getByRole("main")).findByRole("link", { name: /Back to sales/ });
  const went = vi.spyOn(window.history, "go").mockImplementation(() => {});      // a Back that is slow to happen
  fireEvent.click(back); fireEvent.click(back);
  expect(went).toHaveBeenCalledTimes(1);
  await new Promise((r) => setTimeout(r, 600));
  fireEvent.click(back);
  expect(went).toHaveBeenCalledTimes(2);
  went.mockRestore();
});
