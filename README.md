# WarehouseIQ Studio

**Multi-Product Two-Echelon Supply Chain Corridor & Facility Location Decision Support System**

WarehouseIQ Studio is an interactive, browser-based operations research and supply chain modeling workbench. It evaluates joint sourcing, regional warehouse location, and direct-to-plant (**On-Site Hub**) inventory storage decisions across multi-SKU Bills of Materials ($Product \times Supplier \times Warehouse \rightarrow Hub$).

---

## Key Capabilities

- **Two-Echelon Multi-Product Network Modeling:** Define multiple sourced products/SKUs with individual monthly demand and freight rates, assign multiple candidate suppliers per SKU, and evaluate both external regional warehouses and direct **On-Site Hub Storage** (`+ Same as Your Hub`).
- **TOPSIS Multi-Criteria Decision Analysis (MCDA):** Ranks all feasible $Supplier \rightarrow Warehouse \rightarrow Hub$ corridors per SKU across seven customizable cost and benefit criteria (Landed Unit Cost, Predicted End-to-End ETA, Facility Lease Rate, Supplier SLA, Infrastructure, Labour, and Expansion Potential).
- **Pareto Frontier Trade-Off Visualization:** Computes non-dominated corridor sets and renders an interactive SVG scatter plot comparing **Landed Unit Cost (₹/unit)** against **Predicted Transit ETA**, with hover inspection for every corridor.
- **Real-World Road Routing & Spatial GIS Integration:**
  - **OSRM Driving Engine:** Calculates actual road distances and driving durations for inbound ($S \rightarrow W$) and outbound ($W \rightarrow H$) legs, with automatic Haversine fallback.
  - **OpenStreetMap Overpass API:** Scans a 5 km radius around candidate sites for highways, railways, industrial zones, ports, and airfields to compute an empirical infrastructure score.
  - **Demand-Weighted Center-of-Gravity (CoG) Heuristic:** Automatically suggests greenfield warehouse coordinates weighted by product demand and freight intensity.
- **Scenario Persistence & CSV Reporting:** Saves network configurations in `localStorage`, includes a one-click **Chennai–Hosur Multi-Product Demo**, and exports full corridor rankings to CSV.

---

## Repository Structure

```text
warehouseiq-studio/
├── index.html      # Application layout, KPI header, map workspace, and configuration tabs
├── style.css       # Responsive grid styling, Pareto chart styles, and UI theme variables
├── script.js       # OSRM routing, Overpass GIS scanner, TOPSIS solver, and Pareto renderer
├── README.md       # Project documentation, methodology, and GitHub Pages deployment guide
├── LICENSE         # MIT License
└── .gitignore      # Standard OS and editor ignore rules
```

---

## Quick Start & GitHub Pages Deployment

### Run Locally
No build step, Node server, or API keys are required. Clone the repository and open `index.html` in any modern web browser:

```bash
git clone https://github.com/<your-username>/warehouseiq-studio.git
cd warehouseiq-studio
open index.html
```

### Host Live on GitHub Pages
1. Create a new public repository on GitHub (e.g., `warehouseiq-studio`).
2. Upload all files from this archive (`index.html`, `style.css`, `script.js`, `README.md`, `LICENSE`, `.gitignore`).
3. Navigate to **Settings → Pages** in your GitHub repository.
4. Under **Build and deployment → Branch**, select `main` (or `master`) and `/ (root)`, then click **Save**.
5. Your interactive decision-support app will be live at `https://<your-username>.github.io/warehouseiq-studio/`.

---

## Methodology & Modeling Notes

- **Landed Unit Cost:** $\text{Unit Material Price} + (d_{S \rightarrow W} + d_{W \rightarrow H}) \times \text{Freight Rate}$. When inventory is stored on-site at the Hub, $d_{W \rightarrow H} = 0$.
- **Predictive Corridor ETA:** Applies commercial fleet traffic buffers (LCV, HCV, or Urban Peak) to OSRM driving durations plus cross-dock or direct plant receiving dwell times.
- **Multi-Year Network TCO:** Aggregates annual landed procurement spend across all products over the selected planning horizon plus initial facility land/lease capital expenditure.

---

## License

This project is released under the [MIT License](LICENSE).
