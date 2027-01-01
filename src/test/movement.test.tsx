/** The rules every movement follows: for a press, not for the keyboard; never when movement is off; and never in the way. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { App } from "../App";

interface Made { el: Element; frames: Record<string, unknown>; ms: number; finish: () => void }
let made: Made[] = [];
const start = (path: string, motion: "on" | "off" = "on") => {
  localStorage.setItem("enterprise-dashboard.prefs", JSON.stringify({ motion }));
  window.history.pushState({}, "", path);
  render(<App />);
  return within(screen.getByRole("main"));
};
const press = (el: Element) => { fireEvent.pointerDown(el, { clientX: 40, clientY: 30 }); fireEvent.click(el, { detail: 1 }); };
const byKey = (el: Element) => { fireEvent.keyDown(el, { key: "Enter" }); fireEvent.click(el); };
const link = (name: string) => within(document.querySelector<HTMLElement>(".sidebar")!).getByRole("link", { name });
const slides = () => made.filter((m) => m.el.id === "main").map((m) => String((m.frames.transform as string[])[0]));
const unrolls = () => made.filter((m) => m.el.className === "unroll");

beforeEach(() => {
  made = [];
  Element.prototype.animate = function (this: Element, frames: unknown, o: unknown) {
    const run = { onfinish: null as null | (() => void), cancel() {} };
    made.push({ el: this, frames: frames as Record<string, unknown>, ms: (o as { duration: number }).duration, finish: () => act(() => run.onfinish?.()) });
    return run as unknown as Animation;
  } as typeof Element.prototype.animate;
});
afterEach(() => {
  delete (Element.prototype as { animate?: unknown }).animate;
  delete (navigator as { vibrate?: unknown }).vibrate;
  vi.restoreAllMocks(); vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

describe("changing page", () => {
  it("slides in from the side the page is on in the menu, and Back from the other", async () => {
    start("/");
    expect(slides()).toEqual([]); // not on first load
    press(link("Products"));
    press(link("Stock"));
    act(() => window.history.back());
    await waitFor(() => expect(slides()).toHaveLength(3));
    expect(slides()).toEqual(["translateX(28px)", "translateX(-28px)", "translateX(28px)"]);
  });
  it("doesn't move for the keyboard", () => {
    start("/");
    byKey(link("Stock"));
    expect(slides()).toEqual([]);
  });
  it("doesn't move with movement off", () => {
    start("/", "off");
    press(link("Stock"));
    expect(made).toEqual([]);
  });
});

describe("the marker", () => {
  const measured = () => vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const i = this.parentElement ? [...this.parentElement.children].indexOf(this) : 0;
    return { left: i * 90, top: 0, width: 80, height: 40, right: i * 90 + 80, bottom: 40, x: i * 90, y: 0, toJSON() {} };
  });
  const row = (main: ReturnType<typeof start>) => main.getByRole("group", { name: "Day" });
  const marker = (main: ReturnType<typeof start>) => row(main).querySelector<HTMLElement>(".marker")!;

  it("leaves the plain black background where nothing can be measured", () => {
    expect(row(start("/")).dataset.marked).toBeUndefined();
  });
  it("is there at once on first paint and for the keyboard, and glides for a press", async () => {
    measured();
    const main = start("/");
    expect(row(main).dataset.marked).toBe("");
    expect(marker(main).style.transition).toBe("none");
    const at = () => marker(main).style.transform;
    const first = at();
    press(main.getByRole("button", { name: "Yesterday" }));
    expect(at()).not.toBe(first);
    expect(marker(main).style.transition).toBe("");
    byKey(main.getByRole("button", { name: "Today" }));
    expect(at()).toBe(first);
    expect(marker(main).style.transition).toBe("none");
  });
});

describe("opening an item on a phone", () => {
  const rows = async (main: ReturnType<typeof start>) => within(await main.findByRole("list", { name: "List of items" })).getAllByRole("button", { expanded: false });
  const box = (main: ReturnType<typeof start>) => main.queryByRole("textbox", { name: /Counted it/ });
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(400);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 300, height: 400, right: 300, bottom: 400, x: 0, y: 0, toJSON() {} });
  });

  it("unrolls, closes quicker, and is there to use straight away", async () => {
    const main = start("/stock"), row = (await rows(main))[0]!;
    press(row);
    expect(unrolls().map((m) => m.frames.height)).toEqual([["0px", "400px"]]);
    expect(box(main)).toBeTruthy();
    unrolls()[0]!.finish();
    press(row);
    await waitFor(() => expect(unrolls()).toHaveLength(2));
    const [open, shut] = unrolls();
    expect(shut!.frames.height).toEqual(["400px", "0px"]);
    expect(shut!.ms).toBeLessThan(open!.ms);
    expect(open!.ms).toBeLessThanOrEqual(300);
    shut!.finish();
    expect(box(main)).toBeNull();
  });
  it("closes again in a browser whose scrolling answers with a promise, as newer Chrome's does", async () => {
    Element.prototype.scrollIntoView = (() => Promise.resolve()) as unknown as typeof Element.prototype.scrollIntoView;
    const main = start("/stock"), row = (await rows(main))[0]!;
    press(row);
    press(row);
    await waitFor(() => expect(window.location.search).toBe(""));
    await act(async () => {});
    expect(screen.queryByRole("list", { name: "List of items" })).toBeTruthy(); // the page is still there
    expect(row.getAttribute("aria-expanded")).toBe("false");
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });
  it("is simply open or shut for the keyboard", async () => {
    const main = start("/stock"), row = (await rows(main))[0]!;
    byKey(row);
    expect(box(main)).toBeTruthy();
    byKey(row);
    await waitFor(() => expect(box(main)).toBeNull());
    expect(unrolls()).toEqual([]);
  });
});

describe("saving a count", () => {
  it.each(["on", "off"] as const)("says Saved with a tick, and buzzes and rolls only with movement %s", async (motion) => {
    const vibrate = vi.fn(() => true);
    Object.assign(navigator, { vibrate });
    const main = start("/stock?item=p0-1", motion);
    fireEvent.change(await main.findByRole("textbox", { name: /Counted it/ }), { target: { value: "12" } });
    press(main.getByRole("button", { name: "Save count" }));
    const done = await main.findByRole("button", { name: "Saved" });
    expect(done.querySelector(".tick")).toBeTruthy();
    const number = main.getByRole("button", { expanded: true }).querySelector<HTMLElement>(".roll")!;
    expect(number.textContent).toBe("12");
    expect(number.dataset.was).toBe(motion === "on" ? "5" : undefined);
    expect(vibrate).toHaveBeenCalledTimes(motion === "on" ? 1 : 0);
    made.find((m) => m.el === number)?.finish();
    expect(number.dataset.was).toBeUndefined();
    fireEvent.click(main.getByRole("button", { name: "One more" }));
    expect(main.getByRole("button", { name: "Save count" })).toBeTruthy();
  });
});

describe("changing colour", () => {
  const black = (main: ReturnType<typeof start>) => main.getByRole("radio", { name: "Black" });
  const spreads = () => {
    const start = vi.fn((change: () => void) => { change(); return { ready: Promise.resolve() }; });
    Object.assign(document, { startViewTransition: start });
    return start;
  };
  afterEach(() => { delete (document as { startViewTransition?: unknown }).startViewTransition; });

  it("spreads from where it was pressed", async () => {
    const start_ = spreads(), main = start("/settings");
    press(black(main));
    expect(document.documentElement.dataset.look).toBe("black");
    expect(start_).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(made).toHaveLength(1));
    expect((made[0]!.frames.clipPath as string[])[0]).toBe("circle(0px at 40px 30px)");
    expect(made[0]!.ms).toBeLessThanOrEqual(450);
  });
  it.each([["the keyboard", "on", byKey], ["movement off", "off", press]] as const)("just changes for %s", (_why, motion, how) => {
    const start_ = spreads(), main = start("/settings", motion);
    how(black(main));
    expect(document.documentElement.dataset.look).toBe("black");
    expect(start_).not.toHaveBeenCalled();
  });
  it("just changes where the browser can't do it", () => {
    press(black(start("/settings")));
    expect(document.documentElement.dataset.look).toBe("black");
  });
});

describe("losing the internet", () => {
  it("opens the notice smoothly even though nobody pressed anything, and closes it again", () => {
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(60);
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 300, height: 60, right: 300, bottom: 60, x: 0, y: 0, toJSON() {} });
    start("/settings");
    fireEvent.keyDown(document.body, { key: "Tab" });
    act(() => void window.dispatchEvent(new Event("offline")));
    expect(screen.getByText(/^Offline\./)).toBeTruthy();
    expect(unrolls()).toHaveLength(1);
    act(() => void window.dispatchEvent(new Event("online")));
    unrolls()[1]!.finish();
    expect(screen.queryByText(/^Offline\./)).toBeNull();
  });
});
