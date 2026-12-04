# WarehouseIQ Studio (v8)

**Global Multi-Modal Two-Echelon Supply Corridor, Fleet Consolidation & Storage Decision Studio**

WarehouseIQ Studio evaluates domestic and cross-continental two-echelon sourcing and storage networks ($Sellers \times Storage \rightarrow Factory$) across **Road**, **Air Cargo**, and **Ocean Sea Freight** corridors.

---

## Multi-Modal Global Sourcing Capabilities (v8)

- **Three Inbound Transport Modes (`Road`, `Air Freight`, `Ocean Sea Freight`):**
  - **Road (`Road`):** Queries real OSRM driving routes and evaluates commercial trucks (`Mini Tempo`, `Medium LCV`, `Heavy HCV`, `40ft Trailer`).
  - **Air Cargo (`Air Freight`):** Models international/domestic air corridors along geodesic great-circle flight arcs (`780 km/h` cruise + airport customs/terminal dwell) across **Belly Air Cargo (5,000 pcs)** and **Widebody Freighter (25,000 pcs)** with airport drayage dispatch charges.
  - **Ocean Sea Freight (`Ocean Sea Freight`):** Models maritime shipping lanes (`33 km/h` / ~18 knots vessel speed + port customs clearance dwell) across **LCL Shared Container (4,000 pcs)**, **20ft FCL Container (12,000 pcs)**, and **40ft High-Cube FCL (28,000 pcs)** with port-to-warehouse drayage.
  - **Auto Multi-Modal Comparison (`AUTO_ALL`):** Automatically tests Road, Air, and Sea options on any corridor and selects the lowest-total-cost mode (or lets you lock a seller to Road-only, Air-only, or Sea-only).
- **Shared Multi-Item Warehouse Capacity & Stochastic Safety Stock:**
  - Sums combined floor occupancy across all items assigned to each warehouse (`Shared Floor Capacity`) and sizes safety stocks via demand variability ($CV_D$) and cycle service-level $z$-scores.
- **Global Demo Scenario Preset:**
  - Includes both the **Chennai Domestic Demo** and a **Global Multi-Modal Sourcing Demo** (Shenzhen Air/Sea, Busan Sea, Frankfurt Air $\rightarrow$ Chennai).

---

## Running Unit Tests & Building Standalone `index.html`

```bash
# Run unit tests (Node.js 18+)
node --test tests/model.test.js

# Rebuild standalone index.html after editing style.css or js/*.js
node scripts/build-standalone.mjs
```
