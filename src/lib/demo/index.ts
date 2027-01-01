/** The demo: a data source whose every answer is made up on the device. What you save changes it until the page is reloaded, and goes nowhere else. */
import type { DataSource } from "../source";
import { confirmVat, saveCategory, saveCount, shelf } from "./catalogue";
import { pretend } from "./choice";
import { londonToday } from "../home";
import { samplePlaces, sampleSold } from "./places";
import { approvePrice, dropPrice, planPrice, pricePanel, samplePricing, setTarget } from "./pricing";
import { bookDelivery, samplePurchasing, setSupplier, undoDelivery } from "./purchasing";
import { sampleBehind, samplePage } from "./sales";
import { closeIssue, issueNames, setStockSharing, syncNow } from "./sync";

// Every one waits until it is called, so these files can use each other whichever is loaded first.
export const demo: DataSource = {
  sample: true,
  home: async (day) => pretend().home(day ?? londonToday()),
  catalogue: async () => shelf(),
  saveCount: async (option, _location, qty) => ({ ...saveCount(option, qty), sent: !!syncNow().sharing?.enabled }),
  saveCategory: async (product, code) => saveCategory(product, code),
  confirmVat: async (items) => confirmVat(items),
  sales: async (ask) => samplePage(ask),
  salesBehind: async (ask, see, skip) => sampleBehind(ask, see, skip),
  places: async (ask) => samplePlaces(ask),
  soldTo: async (_ask, place) => sampleSold(place),
  pricing: async () => samplePricing(),
  pricePanel: async () => pricePanel(),
  planPrice: async (row, to, reason) => planPrice(row, to, reason),
  approvePrice: async (id) => approvePrice(id),
  dropPrice: async (id) => dropPrice(id),
  setTarget: async (bp) => setTarget(bp),
  purchasing: async () => samplePurchasing(),
  saveDelivery: async (draft, products) => bookDelivery(draft, products),
  undoDelivery: async (id) => undoDelivery(id),
  setSupplier: async (product, name) => setSupplier(product, name),
  sync: async () => syncNow(),
  issueNames: async (issues) => issueNames(issues),
  closeIssue: async (id) => closeIssue(id),
  setStockSharing: async (on) => setStockSharing(on),
};
