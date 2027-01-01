import { expect, it } from "vitest";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { SECTIONS } from "../lib/nav";
import { Guide } from "../pages/Guide";

const code = Object.entries(import.meta.glob("../{pages,components}/*.tsx", { query: "?raw", import: "default", eager: true }) as Record<string, string>)
  .filter(([file]) => !file.endsWith("/Guide.tsx")).map(([, text]) => text).join("\n");

it("names only buttons and pages that exist", () => {
  const { container } = render(<MemoryRouter><Guide /></MemoryRouter>);
  const named = [...container.querySelectorAll("strong")].map((b) => b.textContent!);
  expect(named.length).toBeGreaterThan(20);
  expect(named.filter((n) => !code.includes(n))).toEqual([]);
  for (const a of container.querySelectorAll("a")) expect(SECTIONS.find((s) => s.path === a.getAttribute("href"))?.label).toBe(a.textContent);
});
