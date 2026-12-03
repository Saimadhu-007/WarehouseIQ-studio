# WarehouseIQ Studio

**Two-Echelon Supply Corridor, Fleet Consolidation & Storage Decision Studio**

WarehouseIQ Studio is a modular, browser-based supply chain modeling application that evaluates two-echelon sourcing and storage networks ($Sellers \times Storage \rightarrow Factory$). It compares storing inventory directly at your factory against consolidating through external regional warehouses across total annual cost, transit time, and multi-criteria TOPSIS scores.

---

## What the Application Does

- **Realistic Two-Echelon Cost & Inventory Model:**
  - Models **discrete truck trips** using fixed per-trip dispatch costs, per-km rates, vehicle payload capacities, and shipment batch sizes.
  - Compares candidate inbound vehicles (**Mini Tempo**, **Medium LCV**, **Heavy HCV**, and **40ft Trailer**) per seller and selects the optimal truck for each corridor.
  - Incorporates **annual inventory holding cost**, **safety-stock buffer days**, **stock-out risk penalties**, **bulk consolidation discounts**, and **monthly floor rent multiplied across your multi-year planning horizon**.
  - Enforces **available floor area (sq.ft.)** checks against required cycle + buffer inventory.
- **Three Distinct Decision Lenses:** Separately reports the **Cheapest**, **Fastest**, and **Best-Balanced (TOPSIS)** route for each item so trade-offs are transparent.
- **Address Matching & Honest Routing:**
  - Uses OpenStreetMap Nominatim (rate-limited to 1 request/second with country bias and multi-match selection) to convert street/city addresses into coordinates.
  - Uses OSRM driving routes (with concurrency limiting and commercial truck speed adjustments) and visibly tags any route with an **Estimated** badge if OSRM falls back to straight-line estimation.
- **Full Inline Editing & Stale-State Protection:** Edit any saved Item, Seller, or Storage site anytime; stale results and CSV exports are automatically invalidated whenever inputs change.

---

## Repository Structure

```text
WarehouseIQ-studio/
├── index.html          # Main application layout, accessible modal, and 5-step guide
├── style.css           # Responsive grid styling, focus indicators, and chart layout
├── js/
│   ├── app.js          # UI controller, map interactions, and accessible modal management
│   ├── model.js        # Two-echelon cost/inventory math, Pareto frontier, and TOPSIS solver
│   ├── routing.js      # Rate-limited Nominatim geocoder and concurrency-capped OSRM router
│   ├── storage.js      # Schema-versioned localStorage persistence and data migration
│   └── vehicles.js     # Commercial truck definitions and discrete trip freight calculator
├── tests/
│   └── model.test.js   # Unit tests for freight trips, holding/rent math, TOPSIS, and migration
├── README.md           # Documentation and GitHub Pages deployment guide
├── LICENSE             # MIT License
└── .gitignore          # Standard OS and editor ignore rules
```

---

## Running Locally & Running Tests

Because `index.html` uses ES modules (`<script type="module">`), serve the folder over a local HTTP server:

```bash
# Start a local static server
python3 -m http.server 8080
# Open http://localhost:8080 in your browser

# Run unit tests (Node.js 18+)
node --test tests/model.test.js
```

---

## Deploying Live on GitHub Pages

1. Push all files and folders (`index.html`, `style.css`, `js/`, `tests/`, `README.md`, `LICENSE`, `.gitignore`) to the **root** of your public GitHub repository (`WarehouseIQ-studio`).
2. Open your repository on GitHub and click **Settings** in the top navigation bar.
3. In the left sidebar under **Code and automation**, click **Pages**.
4. Under **Build and deployment → Source**, select **Deploy from a branch**.
5. Select branch **`main`** and folder **`/ (root)`**, then click **Save**.
6. Wait ~60 seconds and refresh the **Settings → Pages** screen to copy your live URL (`https://<your-username>.github.io/WarehouseIQ-studio/`).

---

## Third-Party Services & Privacy

- **Map Tiles:** Carto Positron / Voyager raster tiles (`basemaps.cartocdn.com`) with OpenStreetMap attribution.
- **Geocoding & Routing:** Public OpenStreetMap Nominatim and OSRM demo APIs are queried when you search addresses or calculate routes. For high-volume commercial deployments, replace the endpoint URLs in `js/routing.js` with self-hosted or keyed instances.
