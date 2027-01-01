/**
 * Where every number in the app comes from. To use your own data, start here: README.md lists the few other settings.
 *
 * Write an object with the functions below, fetching from wherever your sales and stock are kept, and export it here in
 * place of `demo`. The pages ask for nothing else. Money is always whole pence, days are "2027-01-31", and times are ISO
 * strings in UTC. When something goes wrong, throw a LoadError (./load.ts) so the page can say what happened.
 */
import type { Catalogue, Counted, VatChoice } from "./catalogue";
import { demo } from "./demo";
import type { HomeSummary } from "./home";
import type { Ask as PlacesAsk, LocationPage, Place, Sold } from "./location";
import type { Panel, Pricing, Row } from "./pricing";
import type { Draft, Purchasing, Saved } from "./purchasing";
import type { Ask, Behind, SalesPage, See } from "./sales";
import type { Issue, SyncInfo } from "./sync";
import type { Product } from "./catalogue";

export interface DataSource {
  /** true = made up. The app then says so at the top of every page. */
  sample: boolean;

  /** Home. `day` left out means today. */
  home(day?: string): Promise<HomeSummary>;

  /** Stock, Products and Scan. */
  catalogue(): Promise<Catalogue>;
  /** Saves a recount. `key` is the same when the same number is tried again, so a count whose reply got lost isn't saved twice. */
  saveCount(option: string, location: string | null, qty: number, key: string): Promise<Counted>;
  /** `was` is what the person saw. Answers how many options lost a VAT rate that only followed the old category. */
  saveCategory(product: string, code: string, was: string): Promise<number>;
  confirmVat(items: VatChoice[]): Promise<void>;

  /** Sales, and the sales behind one of its figures: PER_PAGE of them, newest first, after `skip`. */
  sales(ask: Ask): Promise<SalesPage>;
  salesBehind(ask: Ask, see: See, skip: number): Promise<Behind>;

  /** Location, and what one place bought. */
  places(ask: PlacesAsk): Promise<LocationPage>;
  soldTo(ask: PlacesAsk, place: Place): Promise<Sold>;

  pricing(): Promise<Pricing>;
  pricePanel(option: string): Promise<Panel>;
  planPrice(row: Row, to: number, reason: string): Promise<void>;
  /** Yes to a price somebody else asked for. */
  approvePrice(id: string): Promise<void>;
  dropPrice(id: string): Promise<void>;
  /** In hundredths of a percent: 4000 = 40%. */
  setTarget(bp: number): Promise<void>;

  /** `limit`: how many of the newest deliveries to send. */
  purchasing(limit: number): Promise<Purchasing>;
  /** The draft's own id makes sure it is saved once, however often it is sent. */
  saveDelivery(draft: Draft, products: Product[]): Promise<Saved>;
  undoDelivery(id: string): Promise<Saved>;
  /** An empty name takes the supplier off. Answers the name as it was saved. */
  setSupplier(product: string, name: string): Promise<{ id: string | null; name: string | null }>;

  sync(): Promise<SyncInfo>;
  /** Product names for a few issues, by issueKey(). */
  issueNames(issues: Issue[]): Promise<Map<string, string>>;
  /** Stops trying an order or product that will never come in. */
  closeIssue(id: number): Promise<void>;
  setStockSharing(on: boolean): Promise<void>;
}

export const source: DataSource = demo;
