import type { ReactNode } from "react";
import { Link } from "react-router-dom";

const B = ({ children }: { children: string }) => <strong>{children}</strong>;

/** Names in bold are the real buttons and boxes: guide.test.tsx fails when one is renamed. */
const PARTS: { title: string; items: { ask: string; steps: ReactNode[]; note?: string }[] }[] = [
  { title: "Every day", items: [
    { ask: "See how today is going", steps: [
      <>Open <Link to="/">Home</Link>. It shows today against the same day last week.</>,
      <>Use <B>Shop</B>, <B>Online</B> or <B>Cafe</B> to see one on its own.</>,
      <>Look at <B>Things to do</B>. Anything that needs you is listed there.</>],
      note: "Profit only counts products whose cost is known." },
    { ask: "Find a product", steps: [
      <>Open <Link to="/scan">Scan</Link> and type part of its name, or press <B>Open camera</B> and hold up the barcode.</>,
      <>A barcode scanner works too: scan, and it finds the product.</>] },
  ] },
  { title: "Stock", items: [
    { ask: "Put a stock number right", steps: [
      <>Open <Link to="/stock">Stock</Link> and find the product.</>, <>Tap it, and type how many are on the shelf.</>, <>Press <B>Save count</B>.</>],
      note: "If “One stock count” is on, on the Sync page, the website changes by itself. If it's off, change it there as well." },
    { ask: "See what to order", steps: [
      <>Open <Link to="/purchasing">Purchasing</Link>. It lists what is low or out and still selling, by supplier.</>,
      <>Press <B>Share the list</B> to send it, or <B>Print or save as PDF</B>.</>] },
    { ask: "Book in a delivery", steps: [
      <>Open <Link to="/purchasing">Purchasing</Link> and press <B>Book in a delivery</B>.</>,
      <>Fill in <B>Who it came from</B>, then add each product, the packs and the price of a pack.</>, <>Press <B>Save delivery</B>.</>],
      note: "It adds the stock and works out what each one cost. If “One stock count” is on, on the Sync page, the website goes up by itself, so don't type it in there too. If it's off, add it there as well. A mistake can be put right with “Undo this delivery”." },
  ] },
  { title: "Products and prices", items: [
    { ask: "Choose a category or a VAT rate", steps: [
      <>Open <Link to="/products">Products</Link> and tap the product.</>, <>Choose the category and press <B>Save category</B>, or press its VAT rate.</>,
      <>To check many at once, press <B>VAT to confirm</B>, choose a category, then <B>Confirm all of them</B>.</>],
      note: "If someone else changed it first, nothing more is saved and you see the newest." },
    { ask: "Change a price", steps: [
      <>Open <Link to="/pricing">Pricing</Link> and find the product.</>, <>Type the new price and press <B>Review change</B> to see what it does to the profit.</>,
      <>Approve it, then change it on the website yourself. The list shows which ones are left.</>],
      note: "The app never changes a price on the website or the till." },
  ] },
  { title: "Looking back", items: [
    { ask: "See sales for any dates", steps: [
      <>Open <Link to="/sales">Sales</Link>. Choose a day, week, month, year or your own dates.</>, <>Tap any figure to see the sales behind it.</>] },
    { ask: "Get a weekly or monthly report", steps: [
      <>Open <Link to="/reports">Reports</Link> and choose the week or month.</>, <>Press <B>Print or save as PDF</B>, or <B>Spreadsheet</B>.</>] },
    { ask: "See where orders go", steps: [<>Open <Link to="/location">Location</Link>. Tap a place to see what sold there.</>] },
  ] },
  { title: "When something looks wrong", items: [
    { ask: "Sales have stopped coming in", steps: [
      <>Open <Link to="/sync">Sync</Link>. It says whether the website or the till has stopped, and why.</>, <>Press <B>Check now</B>.</>],
      note: "Nothing is lost. Sales made in between arrive once it is connected again." },
    { ask: "Keep one stock number for the till and the website", steps: [
      <>Open <Link to="/sync">Sync</Link> and find <B>One stock count</B>.</>, <>Press <B>Turn on</B>, then press again to say yes.</>],
      note: "With it on, a till sale or a count changes the website's stock too. In the demo nothing is sent." },
    { ask: "There's no internet", steps: [<>The demo works without it, because its numbers are made on this device. With your own data you see the last copy saved here, with the time it was saved.</>] },
    { ask: "The text is hard to read", steps: [<>Open <Link to="/settings">Settings</Link>. Change the <B>Text size</B>, or pick OpenDyslexic under <B>Font</B>.</>] },
  ] },
];

export function Guide() {
  return (
    <>
      <div className="page-head"><div><h1>Guide</h1><p className="sub">Tap a question to see how.</p></div></div>
      {PARTS.map((p) => (
        <section key={p.title} className="guide">
          <h2>{p.title}</h2>
          {p.items.map((i) => (
            <details key={i.ask}>
              <summary>{i.ask}</summary>
              <ol>{i.steps.map((s, n) => <li key={n}>{s}</li>)}</ol>
              {i.note && <p className="note">{i.note}</p>}
            </details>
          ))}
        </section>
      ))}
    </>
  );
}
