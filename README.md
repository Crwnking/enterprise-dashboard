# Enterprise Dashboard

A dashboard for a small shop: sales, stock, purchasing, prices and reports, on a laptop, a tablet or a phone.

**This is a demo.** Every number, product, brand and supplier in it is made up, and there is no backend. Nothing you save
is sent anywhere, and it is gone when you reload the page. Your browser only remembers how the app
looks, a count or delivery you typed but didn't save, and small things like the map view and the last report. To use it
for a real shop you have to
[connect your own data](#connect-your-own-data), which means writing some code.

## Run it

You need [Node.js](https://nodejs.org/) 24 (24.15 or newer), 26, or 22 (22.22.2 or newer).

```sh
npm ci
npm run dev        # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run typecheck` | Checks the types |
| `npm test` | Runs the tests |
| `npm run build` | Makes the finished app in `dist` |
| `npm run preview` | Shows that finished app |

The app reads its page from the address, so a web server has to answer every unknown address with `index.html`. It also has to be at
the top of its address, like `shop.example.com`: in a folder, such as a GitHub Pages project address, it won't work as it is.

The demo always shows today as a finished day, so some of today's sales can have a time later than now.

To see how the pages cope with difficult data, open the app with `?data=worst` (very long names, 2,400 products, losses
and failures), `?data=one` or `?data=empty` at the end of the address.

## Pages

| Page | What it shows |
|---|---|
| Home | Today against the same day last week, the week, and the jobs that need doing. You can move or hide each part |
| Sales | Any day, week, month, year or dates, by channel, with the sales behind every figure |
| Stock | What is out, low or never counted, and a form to save a count |
| Scan | Finds a product by barcode, with the camera where the browser can read one, or by typing |
| Products | Categories, VAT rates, prices and barcodes |
| Purchasing | What to order from each supplier, and booking in a delivery with its cost |
| Pricing | Prices that look wrong, low profit, missing costs, and a check before you change a price |
| Reports | Finished weeks and months, to print or save as a spreadsheet |
| Location | Where online orders went, on a flat or 3D map of the UK, Europe and the world |
| Sync | Whether the website and the till are coming in, and what couldn't be read |
| Guide | How to do each job |
| Settings | Colour, text size, font, bold text and animation |

There are three sales channels: the shop, online, and a cafe.

## Connect your own data

Everything the pages show comes through one file, [`src/lib/source.ts`](src/lib/source.ts). It describes a `DataSource`:
one function for each thing a page asks for, with the exact shape of the answer.

1. Write an object with those functions, each fetching from your own system.
2. Set `sample: false`, so the app stops saying its numbers are made up.
3. Export it from `src/lib/source.ts` in place of `demo`.

The demo in [`src/lib/demo`](src/lib/demo) is a complete example. You can start from it and replace one function at a time.

- Money is whole pence. VAT rates and margins are hundredths of a percent, so 2000 is 20%.
- When something goes wrong, throw a `LoadError` (`src/lib/load.ts`) and the page says what happened.
- With `sample: false`, the last answer to each page is kept in the browser and shown when there is no connection.
- Change the shop's name in `src/lib/shop.ts`, its categories in `src/lib/taxonomy.ts`, and the first day of its records
  (`FIRST_DAY`) in `src/lib/sales.ts`.

There is no sign-in. If you add one, call `clearCopies()` (`src/lib/copies.ts`) when somebody signs out, then reload the
page, or the next person sees what they left. If your data is private, your own server has to check who is asking. Never put a secret key in this
app: anyone who can open it can read everything in it.

The dates, money and VAT are for the UK, and days follow London time. The VAT rates in the demo are examples, not advice.

## Accessibility

- Plain white, plain black, or white and black, and it can follow the device.
- Three text sizes, bold text, and a choice of Inter, OpenDyslexic or Atkinson Hyperlegible.
- Animation follows the device's reduced motion setting and can be turned off.
- Made to work with a keyboard. Ups, downs and problems always have a word or an arrow as well as a colour.
- Every figure on the map is also in a list beside it.

It hasn't had a formal accessibility audit. If something gets in your way, please open an issue.

## Licence

The code is under the [MIT licence](LICENSE). The map data and fonts have their own licences, and the map data needs a
credit: see [NOTICE.md](NOTICE.md).
