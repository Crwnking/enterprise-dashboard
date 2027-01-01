/** What happens with a real data source: the last answer is kept, and shown only when it is the right one. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoadError } from "../lib/load";

const real = vi.hoisted(() => ({ source: { sample: false } }));
vi.mock("../lib/source", () => real);
import { clearCopies, readWithCopy } from "../lib/copies";

const lost = () => Promise.reject(new TypeError("fetch failed"));
beforeEach(() => { real.source.sample = false; });

describe("the copy kept on the device", () => {
  it("is shown, with the time it was read, when the source can't be reached", async () => {
    const live = await readWithCopy("sales", "december", async () => ({ took: 5 }));
    expect(live).toMatchObject({ data: { took: 5 }, source: "live" });
    expect(await readWithCopy("sales", "december", lost)).toEqual({ ...live, source: "cached" });
  });
  it("is never shown for other dates or another page", async () => {
    await readWithCopy("sales", "december", async () => 5);
    await expect(readWithCopy("sales", "november", lost)).rejects.toThrow("fetch failed");
    await expect(readWithCopy("places", "december", lost)).rejects.toThrow("fetch failed");
  });
  it("doesn't hide that the source answered with a problem", async () => {
    await readWithCopy("sales", "december", async () => 5);
    await expect(readWithCopy("sales", "december", () => Promise.reject(new LoadError("no", true, "not_allowed")))).rejects.toThrow("no");
  });
  it("goes when it is cleared, and nothing else does", async () => {
    await readWithCopy("sales", "december", async () => 5);
    localStorage.setItem("enterprise-dashboard.prefs", "{}");
    clearCopies();
    expect(Object.keys(localStorage)).toEqual(["enterprise-dashboard.prefs"]);
  });
  it("isn't made for the demo, or where no copy is wanted", async () => {
    await readWithCopy(null, "", async () => 5);
    real.source.sample = true;
    expect((await readWithCopy("sales", "december", async () => 5)).source).toBe("sample");
    expect(localStorage).toHaveLength(0);
  });
});
