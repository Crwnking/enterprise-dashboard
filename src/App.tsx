import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Shell } from "./components/Shell";
import { PrefsProvider } from "./lib/usePrefs";
import { BookIn } from "./pages/BookIn";
import { Guide } from "./pages/Guide";
import { Home } from "./pages/Home";
import { Location } from "./pages/Location";
import { More, NotFound } from "./pages/More";
import { Pricing } from "./pages/Pricing";
import { Products } from "./pages/Products";
import { Purchasing } from "./pages/Purchasing";
import { Reports } from "./pages/Reports";
import { Sales } from "./pages/Sales";
import { Scan } from "./pages/Scan";
import { Settings } from "./pages/Settings";
import { Stock } from "./pages/Stock";
import { Sync } from "./pages/Sync";

export function App() {
  return (
    <BrowserRouter>
      <PrefsProvider>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<Home />} />
            <Route path="sales" element={<Sales />} />
            <Route path="stock" element={<Stock />} />
            <Route path="scan" element={<Scan />} />
            <Route path="products" element={<Products />} />
            <Route path="purchasing" element={<Purchasing />} />
            <Route path="purchasing/new" element={<BookIn />} />
            <Route path="pricing" element={<Pricing />} />
            <Route path="reports" element={<Reports />} />
            <Route path="location" element={<Location />} />
            <Route path="sync" element={<Sync />} />
            <Route path="guide" element={<Guide />} />
            <Route path="settings" element={<Settings />} />
            <Route path="more" element={<More />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </PrefsProvider>
    </BrowserRouter>
  );
}
