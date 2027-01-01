import type { IconName } from "../components/Icon";

/** Every page in the menu, in the order shown. */
export interface Section {
  path: string;
  label: string;
  icon: IconName;
}

export const SECTIONS: Section[] = [
  { path: "/", label: "Home", icon: "home" },
  { path: "/sales", label: "Sales", icon: "sales" },
  { path: "/stock", label: "Stock", icon: "stock" },
  { path: "/scan", label: "Scan", icon: "scan" },
  { path: "/products", label: "Products", icon: "products" },
  { path: "/purchasing", label: "Purchasing", icon: "purchasing" },
  { path: "/pricing", label: "Pricing", icon: "pricing" },
  { path: "/reports", label: "Reports", icon: "reports" },
  { path: "/location", label: "Location", icon: "map" },
  { path: "/sync", label: "Sync", icon: "sync" },
  { path: "/guide", label: "Guide", icon: "guide" },
  { path: "/settings", label: "Settings", icon: "settings" },
];

/** Bottom tabs on phones and tablets held upright. */
export const TABS = [
  { path: "/", label: "Home", icon: "home" },
  { path: "/stock", label: "Stock", icon: "stock" },
  { path: "/scan", label: "Scan", icon: "scan" },
  { path: "/sales", label: "Sales", icon: "sales" },
  { path: "/more", label: "More", icon: "more" },
] as const satisfies readonly { path: string; label: string; icon: IconName }[];

/** The menu's own list. Settings sits at its foot. */
export const MENU = SECTIONS.filter((s) => s.path !== "/settings");

/** Where a page comes in the menu, to know which side it slides in from. With the phone's tabs, pages under More come after it. */
export function placeOf(path: string, tabs: boolean): number {
  const menu = [...MENU.map((s) => s.path), "/settings"], bar = TABS.map((t): string => t.path);
  const all = tabs ? [...bar, ...menu] : [...menu, ...bar];
  return all.includes(path) ? all.indexOf(path) : all.length;
}
