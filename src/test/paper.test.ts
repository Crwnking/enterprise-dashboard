import { afterEach, describe, expect, it, vi } from "vitest";
import { troubleWords } from "../components/Viewfinder";
import { printPage, saveFile } from "../lib/paper";

const make = URL.createObjectURL, drop = URL.revokeObjectURL;
afterEach(() => { Object.assign(URL, { createObjectURL: make, revokeObjectURL: drop }); vi.useRealTimers(); vi.restoreAllMocks(); });

describe("printing and saving", () => {
  it("opens the browser's own print window", () => {
    const print = vi.fn();
    vi.stubGlobal("print", print);
    printPage();
    expect(print).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
  it("saves the same bytes under the name it was given, and tidies up after itself", async () => {
    vi.useFakeTimers();
    let blob: Blob | null = null, saved = "";
    const drop = vi.fn();
    Object.assign(URL, { createObjectURL: (b: Blob) => { blob = b; return "blob:made-up"; }, revokeObjectURL: drop });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { saved = `${this.download} ${this.href}`; });
    await saveFile("a.xlsx", "x/y", new Uint8Array([0, 200, 255]));
    expect(saved).toBe("a.xlsx blob:made-up");
    expect([blob!.type, blob!.size]).toEqual(["x/y", 3]);
    expect(document.querySelector("a[download]")).toBeNull();
    expect(drop).not.toHaveBeenCalled();                 // still being read
    vi.advanceTimersByTime(60_000);
    expect(drop).toHaveBeenCalledWith("blob:made-up");
  });
  it("rejects when the file couldn't be made", async () => {
    Object.assign(URL, { createObjectURL: () => { throw new Error("full"); } });
    await expect(saveFile("a.xlsx", "x/y", new Uint8Array([1]))).rejects.toThrow("full");
  });
});

it("says what to do about a camera that won't work, naming the button to press", () => {
  expect(troubleWords("refused", "Open camera")).toMatch(/beside the address.*press Open camera again/);
  expect(troubleWords("busy", "Scan a barcode")).toContain("press Scan a barcode again");
  for (const t of ["none", "cant"] as const) expect(troubleWords(t, "Open camera")).toContain("Type the number instead");
});
