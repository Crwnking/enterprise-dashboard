# Notices

Enterprise Dashboard's own code is under the MIT licence (see `LICENSE`). It also includes, or is built with, work by
other people. Keep these notices if you share the app or anything made from it.

## Map data

### The UK (`src/lib/mapData.ts`)

Made by `scripts/build-map.mjs` from two open data sets, both under the
[Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/):

- Ordnance Survey [Code-Point Open](https://www.ordnancesurvey.co.uk/products/code-point-open), October 2026: one point
  for each postcode area and district in Great Britain.
- Office for National Statistics, Countries (December 2025) Boundaries UK BUC: the outline.

Required credit, also shown under the map in the app:

> Contains OS data © Crown copyright and database right 2026.
> Contains Royal Mail data © Royal Mail copyright and database right 2026.
> Contains National Statistics data © Crown copyright and database right 2026.
> Source: Office for National Statistics licensed under the Open Government Licence v.3.0.

Code-Point Open doesn't cover Northern Ireland, so BT is a single point worked out from the outline.

The MIT licence covers the code, not this data. If you use the data you have to keep the credit above.

### The world (`src/lib/worldData.ts`)

Made by `scripts/build-world.mjs` from [Natural Earth](https://www.naturalearthdata.com/) 1:50m, version 5.1.1, which is
in the public domain. The projection is Equal Earth, by Šavrič, Patterson and Jenny (2018).

## Fonts

All three come from [Fontsource](https://fontsource.org/) packages and are under the
[SIL Open Font License 1.1](https://openfontlicense.org/). The build copies the font files into `dist`, and their
licences into `dist/licences`, so they travel together. The fonts stay under their own licence and may not be sold by
themselves.

| Font | Package | Copyright |
|---|---|---|
| Inter | `@fontsource-variable/inter` | 2016 The Inter Project Authors (https://github.com/rsms/inter) |
| OpenDyslexic | `@fontsource/opendyslexic` | 2012 to 2019 Abbie Gonzalez, with Reserved Font Name OpenDyslexic |
| Atkinson Hyperlegible | `@fontsource/atkinson-hyperlegible` | 2020 Braille Institute of America, Inc. |

## Icons

The cog, warning and no-internet icons in `src/components/Icon.tsx` are based on [Feather](https://feathericons.com/), under
the MIT licence:

> The MIT License (MIT)
>
> Copyright (c) 2013-2023 Cole Bemis
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
> copies of the Software, and to permit persons to whom the Software is
> furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## Libraries in the built app

| Library | Licence |
|---|---|
| React, React DOM and Scheduler (Meta Platforms, Inc. and affiliates) | MIT |
| React Router (React Training LLC, Remix Software Inc. and Shopify Inc.) | MIT |
| Workbox, for opening without the internet (Google LLC) | MIT |

Their full licences are put in `dist/licences` by the build too, with a copy of this file.

## Tools used to build and test it

These aren't part of the built app: Vite, Vitest, vite-plugin-pwa, jsdom and Testing Library (MIT), TypeScript
(Apache-2.0) and Lightning CSS (MPL-2.0). `package-lock.json` lists every package with its licence.
