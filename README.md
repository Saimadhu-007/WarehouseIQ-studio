# WarehouseIQ Studio

**Two-Echelon Supply Corridor, Fleet Consolidation & Storage Decision Studio**

WarehouseIQ Studio is a browser-based supply chain modeling application that evaluates two-echelon sourcing and storage networks ($Sellers \times Storage \rightarrow Factory$).

## Zero-Setup Usage (Works via `file://` & GitHub Pages — Zero API Keys)

- **No API Keys or Referer Blocks:** Uses keyless public **Esri World Street Map** (`server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}`) with automatic fallback to **Esri World Topo Map** and **USGS Imagery**, avoiding `tile.openstreetmap.org` 403 Referer blocks on `file://` and third-party apps as well as Carto API key watermarks.
- **Double-Click `index.html`:** All styles and application modules are self-contained inside `index.html`, so every button, tab, demo scenario, and calculation works immediately when opened directly from your file explorer (`file://`) or hosted on GitHub Pages.
- **Deploy on GitHub Pages:** Upload `index.html` (and optionally `js/`, `tests/`, `style.css`) to the root of your public GitHub repository (`WarehouseIQ-studio`) and enable GitHub Pages on branch `main` (`/ (root)`).
