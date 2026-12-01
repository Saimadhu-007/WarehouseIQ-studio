(() => {
"use strict";

const STORAGE_KEY = "warehouseiq_studio_v3";

const criteria = [
  { key: "landedUnitCost", label: "Landed Unit Cost (Mat. + Freight)", type: "cost", weight: 30 },
  { key: "totalEtaMin", label: "Predicted End-to-End ETA", type: "cost", weight: 20 },
  { key: "whLand", label: "Warehouse Land / Lease Rate", type: "cost", weight: 15 },
  { key: "supReliability", label: "Supplier Reliability & SLA", type: "benefit", weight: 15 },
  { key: "whInfra", label: "Warehouse Infrastructure", type: "benefit", weight: 10 },
  { key: "whLabour", label: "Labour Availability", type: "benefit", weight: 5 },
  { key: "whExpansion", label: "Expansion Potential", type: "benefit", weight: 5 }
];

let pinMode = "supplier";
let hubPoint = { name: "Chennai Base / Demand Hub (H)", lat: 13.0827, lng: 80.2707 };
let products = [];
let suppliers = [];
let warehouses = [];
let mapLayers = [];
let cogMarker = null;
const routeCache = new Map();

const $ = id => document.getElementById(id);

function esc(s) {
  return String(s).replace(/[&<>"']/g, ch => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  }[ch]));
}

function fmtTime(mins) {
  const m = Math.max(1, Math.round(mins));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return h > 0 ? `${h}h ${rem}m` : `${rem}m`;
}

function fmtArrival(mins) {
  const dt = new Date(Date.now() + Math.round(mins) * 60000);
  return dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) +
         " (" + dt.toLocaleDateString([], { month: "short", day: "numeric" }) + ")";
}

function isAtHub(lat, lon) {
  return Math.abs(lat - hubPoint.lat) < 0.0005 && Math.abs(lon - hubPoint.lng) < 0.0005;
}

// ==========================================
// TABS & MAP PIN MODE SWITCHING
// ==========================================
document.querySelectorAll(".tab-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-pane").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    $(btn.dataset.tab).classList.add("active");

    if (btn.dataset.tab === "tabSuppliers") setPinMode("supplier", false);
    if (btn.dataset.tab === "tabWarehouses") setPinMode("warehouse", false);
  });
});

function setPinMode(mode, syncTab = true) {
  pinMode = mode;
  $("modeSupBtn").classList.toggle("active", mode === "supplier");
  $("modeHubBtn").classList.toggle("active", mode === "hub");
  $("modeWhBtn").classList.toggle("active", mode === "warehouse");

  const titles = {
    supplier: "Active Pin: Supplier",
    hub: "Active Pin: Your Hub",
    warehouse: "Active Pin: Warehouse"
  };
  $("activePinPill").textContent = titles[mode];

  if (syncTab) {
    if (mode === "supplier") document.querySelector('[data-tab="tabSuppliers"]').click();
    if (mode === "warehouse") document.querySelector('[data-tab="tabWarehouses"]').click();
  }
}

$("modeSupBtn").addEventListener("click", () => setPinMode("supplier"));
$("modeHubBtn").addEventListener("click", () => setPinMode("hub"));
$("modeWhBtn").addEventListener("click", () => setPinMode("warehouse"));

// ==========================================
// LEAFLET MAP SETUP
// ==========================================
if (typeof L === "undefined") {
  $("mapBannerMsg").textContent = "Map library failed to load. Check internet connection.";
  return;
}

const map = L.map("map", { center: [12.95, 79.15], zoom: 8 });

L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
  { maxZoom: 19, attribution: "Tiles &copy; Esri, HERE, Garmin, OpenStreetMap contributors" }
).addTo(map);

const hubIcon = L.divIcon({
  className: "",
  html: `<div style="background:#0f213a;color:#fff;border:3px solid #fff;border-radius:50%;width:30px;height:30px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:12px;box-shadow:0 3px 10px rgba(0,0,0,.35)">H</div>`,
  iconSize: [30, 30],
  iconAnchor: [15, 15]
});

const draftIcon = L.divIcon({
  className: "",
  html: `<div style="background:#7c3aed;color:#fff;border:2.5px solid #fff;border-radius:50%;width:22px;height:22px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;box-shadow:0 2px 8px rgba(0,0,0,.3)">+</div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11]
});

const hubMarker = L.marker([hubPoint.lat, hubPoint.lng], { draggable: true, icon: hubIcon })
  .addTo(map)
  .bindPopup("<b>Your Base / Demand Hub (H)</b><br>Drag or click map to reposition");

const draftMarker = L.marker([12.7409, 77.8253], { draggable: true, icon: draftIcon })
  .addTo(map)
  .bindPopup("<b>Draft Coordinates</b><br>Click map to move pin");

function syncOnSiteHubWarehouses() {
  warehouses.forEach(w => {
    if (w.isSameAsHub) {
      w.lat = hubPoint.lat;
      w.lon = hubPoint.lng;
    }
  });
}

function updateHubUI() {
  hubMarker.setLatLng([hubPoint.lat, hubPoint.lng]);
  $("hubLabel").textContent = hubPoint.name;
  $("hubCoordLabel").textContent = `${hubPoint.lat.toFixed(5)}, ${hubPoint.lng.toFixed(5)}`;
  syncOnSiteHubWarehouses();
}

function setDraftCoords(lat, lng) {
  draftMarker.setLatLng([lat, lng]);
  if (pinMode === "supplier") {
    $("supLat").value = Number(lat).toFixed(6);
    $("supLon").value = Number(lng).toFixed(6);
    $("mapBannerMsg").textContent = `Supplier draft coordinates set: ${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
  } else if (pinMode === "warehouse") {
    $("whLat").value = Number(lat).toFixed(6);
    $("whLon").value = Number(lng).toFixed(6);
    $("mapBannerMsg").textContent = `Warehouse draft coordinates set: ${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
  }
}

hubMarker.on("dragend", e => {
  const p = e.target.getLatLng();
  hubPoint = { name: "Custom Demand Hub (H)", lat: p.lat, lng: p.lng };
  updateHubUI();
  renderNodes();
  persist();
});

draftMarker.on("dragend", e => {
  const p = e.target.getLatLng();
  setDraftCoords(p.lat, p.lng);
});

map.on("click", e => {
  if (pinMode === "hub") {
    hubPoint = { name: "Selected Demand Hub (H)", lat: e.latlng.lat, lng: e.latlng.lng };
    updateHubUI();
    renderNodes();
    persist();
    $("mapBannerMsg").textContent = "Base Hub updated. Switch to Supplier or Warehouse Pin to add sites.";
  } else {
    setDraftCoords(e.latlng.lat, e.latlng.lng);
  }
});

$("centerHubBtn").addEventListener("click", () => {
  map.setView([hubPoint.lat, hubPoint.lng], 12);
  hubMarker.openPopup();
});

// ==========================================
// "SAME AS YOUR HUB" WAREHOUSE BUTTON
// ==========================================
function addSameAsHubWarehouse() {
  const existing = warehouses.find(w => w.isSameAsHub || isAtHub(w.lat, w.lon));
  if (existing) {
    document.querySelector('[data-tab="tabWarehouses"]').click();
    $("panelStatus").textContent = `On-site Hub storage ("${existing.name}") is already in your candidate warehouses.`;
    map.setView([hubPoint.lat, hubPoint.lng], 12);
    return;
  }

  const area = Math.max(500, Number($("whArea").value) || 25000);
  warehouses.push({
    id: "w_hub_" + Date.now(),
    name: `On-Site Hub Storage (${hubPoint.name.replace(/\s*\(H\)\s*$/i, "")})`,
    area,
    lat: hubPoint.lat,
    lon: hubPoint.lng,
    land: 0,
    labour: 9,
    infra: 9,
    expansion: 6,
    isSameAsHub: true
  });

  document.querySelector('[data-tab="tabWarehouses"]').click();
  persist();
  renderNodes();
  map.setView([hubPoint.lat, hubPoint.lng], 11);
  $("panelStatus").textContent = `Added On-Site Hub Storage at ${hubPoint.lat.toFixed(5)}, ${hubPoint.lng.toFixed(5)} (0 km outbound transit).`;
}

$("sameAsHubBtn").addEventListener("click", addSameAsHubWarehouse);
$("quickSameAsHubBtn").addEventListener("click", addSameAsHubWarehouse);

// ==========================================
// CENTER OF GRAVITY (CoG) GREENFIELD CALCULATOR
// ==========================================
$("cogSuggestBtn").addEventListener("click", () => {
  if (!suppliers.length) {
    $("mapBannerMsg").textContent = "Add at least one supplier first to compute the Center of Gravity.";
    return;
  }

  let weightedLatSum = 0;
  let weightedLngSum = 0;
  let totalWeight = 0;

  suppliers.forEach(s => {
    const prod = products.find(p => p.id === s.productId);
    const w = prod ? Math.max(1, prod.monthlyDemand * prod.freightRate) : 1;
    weightedLatSum += s.lat * w;
    weightedLngSum += s.lon * w;
    totalWeight += w;
  });

  const avgSupLat = weightedLatSum / totalWeight;
  const avgSupLng = weightedLngSum / totalWeight;

  const cogLat = Number(((avgSupLat + hubPoint.lat) / 2).toFixed(6));
  const cogLng = Number(((avgSupLng + hubPoint.lng) / 2).toFixed(6));

  if (cogMarker) map.removeLayer(cogMarker);

  const cogIcon = L.divIcon({
    className: "",
    html: `<div style="background:#f59e0b;color:#0f172a;border:2.5px solid #0f172a;border-radius:8px;padding:2px 6px;font-weight:800;font-size:10px;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,.3)">CoG</div>`,
    iconSize: [36, 22],
    iconAnchor: [18, 11]
  });

  cogMarker = L.marker([cogLat, cogLng], { icon: cogIcon })
    .addTo(map)
    .bindPopup(`<b>Demand-Weighted Center-of-Gravity Site</b><br>${cogLat}, ${cogLng}<br>Coordinates copied to Warehouse form.`)
    .openPopup();

  setPinMode("warehouse");
  setDraftCoords(cogLat, cogLng);
  if (!$("whName").value.trim()) {
    $("whName").value = "CoG Greenfield Site";
  }
  map.setView([cogLat, cogLng], 10);
  $("mapBannerMsg").textContent = `Demand-weighted Center-of-Gravity site (${cogLat}, ${cogLng}) loaded into Warehouse tab.`;
});

// ==========================================
// SEARCH & GEOLOCATION
// ==========================================
$("searchBtn").addEventListener("click", searchPlace);
$("searchInput").addEventListener("keydown", e => { if (e.key === "Enter") searchPlace(); });

async function searchPlace() {
  const q = $("searchInput").value.trim();
  if (!q) return;
  $("mapBannerMsg").textContent = "Searching OpenStreetMap Nominatim...";
  try {
    const r = await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=" + encodeURIComponent(q));
    if (!r.ok) throw new Error("Geocoding service unavailable");
    const data = await r.json();
    if (!data.length) throw new Error("No matching location found.");
    const lat = Number(data[0].lat);
    const lng = Number(data[0].lon);
    const shortName = data[0].display_name.split(",")[0];
    map.setView([lat, lng], 11);

    if (pinMode === "hub") {
      hubPoint = { name: `${shortName} Hub (H)`, lat, lng };
      updateHubUI();
      renderNodes();
      persist();
      $("mapBannerMsg").textContent = `Base Hub set to ${shortName}.`;
    } else if (pinMode === "supplier") {
      setDraftCoords(lat, lng);
      if (!$("supName").value.trim()) $("supName").value = `${shortName} Supplier`;
    } else {
      setDraftCoords(lat, lng);
      if (!$("whName").value.trim()) $("whName").value = `${shortName} Warehouse`;
    }
  } catch (err) {
    $("mapBannerMsg").textContent = err.message;
  }
}

$("geoBtn").addEventListener("click", () => {
  if (!navigator.geolocation) {
    $("mapBannerMsg").textContent = "Geolocation not supported by this browser.";
    return;
  }
  navigator.geolocation.getCurrentPosition(
    pos => {
      const { latitude: lat, longitude: lng } = pos.coords;
      map.setView([lat, lng], 11);
      if (pinMode === "hub") {
        hubPoint = { name: "My GPS Hub (H)", lat, lng };
        updateHubUI();
        renderNodes();
        persist();
      } else {
        setDraftCoords(lat, lng);
      }
    },
    () => { $("mapBannerMsg").textContent = "Location access was declined."; }
  );
});

// ==========================================
// OSM INFRASTRUCTURE SCAN
// ==========================================
$("osmScanBtn").addEventListener("click", async () => {
  const lat = Number($("whLat").value);
  const lon = Number($("whLon").value);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    $("panelStatus").textContent = "Set valid warehouse coordinates first.";
    return;
  }
  $("panelStatus").textContent = "Scanning 5 km radius for highways, rail, and industrial zones...";
  const query = `[out:json][timeout:20];(way(around:5000,${lat},${lon})["highway"];way(around:5000,${lat},${lon})["railway"];node(around:5000,${lat},${lon})["railway"="station"];node(around:5000,${lat},${lon})["aeroway"="aerodrome"];way(around:5000,${lat},${lon})["industrial"];way(around:5000,${lat},${lon})["landuse"="industrial"];node(around:5000,${lat},${lon})["harbour"];);out tags;`;

  try {
    const r = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      body: query,
      headers: { "Content-Type": "text/plain" }
    });
    if (!r.ok) throw new Error("Overpass status " + r.status);
    const data = await r.json();
    const tags = data.elements || [];
    const cnt = fn => tags.filter(x => fn(x.tags || {})).length;
    const roads = cnt(t => !!t.highway);
    const rail = cnt(t => !!t.railway);
    const ind = cnt(t => !!t.industrial || t.landuse === "industrial");
    const log = cnt(t => !!t.harbour || !!t.aeroway);

    const score = Math.min(10, Math.max(1, Math.round(
      1 + Math.log1p(roads)*1.4 + Math.log1p(rail)*0.7 + Math.log1p(ind)*0.8 + Math.log1p(log)*0.8
    )));
    $("whInfra").value = score;
    $("panelStatus").textContent = `OSM 5 km Scan: ${roads} roads, ${rail} rail, ${ind} industrial features -> Infra Score ${score}/10.`;
  } catch (_) {
    $("panelStatus").textContent = "Overpass API busy; adjust infrastructure score manually.";
  }
});

// ==========================================
// PRODUCTS, SUPPLIERS & WAREHOUSES CRUD
// ==========================================
$("addProdBtn").addEventListener("click", () => {
  const name = $("prodName").value.trim();
  const code = $("prodCode").value.trim() || `SKU-${products.length + 1}`;
  const monthlyDemand = Number($("prodDemand").value);
  const freightRate = Number($("prodFreight").value);

  if (!name) return ($("panelStatus").textContent = "Enter a product or SKU name.");
  if (!Number.isFinite(monthlyDemand) || monthlyDemand <= 0) {
    return ($("panelStatus").textContent = "Monthly demand must be greater than 0.");
  }
  if (!Number.isFinite(freightRate) || freightRate < 0) {
    return ($("panelStatus").textContent = "Freight rate must be 0 or greater.");
  }

  products.push({
    id: "p_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
    code,
    name,
    monthlyDemand,
    freightRate
  });

  $("prodName").value = "";
  $("prodCode").value = "";
  persist();
  renderNodes();
  $("panelStatus").textContent = `Product "${name}" (${code}) added — now assign suppliers to it in the Suppliers tab.`;
});

$("addSupBtn").addEventListener("click", () => {
  if (!products.length) {
    return ($("panelStatus").textContent = "Create at least one Product in the Products tab first.");
  }
  const productId = $("supProduct").value;
  const prod = products.find(p => p.id === productId);
  if (!prod) return ($("panelStatus").textContent = "Select a valid product for this supplier.");

  const name = $("supName").value.trim();
  const unitPrice = Number($("supPrice").value);
  const lat = Number($("supLat").value);
  const lon = Number($("supLon").value);
  const reliability = Number($("supRel").value);

  if (!name) return ($("panelStatus").textContent = "Enter a supplier name.");
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return ($("panelStatus").textContent = "Enter valid supplier latitude & longitude.");
  }
  if (!Number.isFinite(unitPrice) || unitPrice < 0) {
    return ($("panelStatus").textContent = "Enter a valid non-negative unit price.");
  }
  if (!Number.isFinite(reliability) || reliability < 1 || reliability > 10) {
    return ($("panelStatus").textContent = "Reliability score must be 1–10.");
  }

  suppliers.push({
    id: "s_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
    productId,
    name, unitPrice, lat, lon, reliability
  });
  $("supName").value = "";
  persist();
  renderNodes();
  $("panelStatus").textContent = `Supplier "${name}" added for ${prod.name} (₹${unitPrice}/unit).`;
});

$("addWhBtn").addEventListener("click", () => {
  const name = $("whName").value.trim();
  const area = Math.max(500, Number($("whArea").value) || 25000);
  const lat = Number($("whLat").value);
  const lon = Number($("whLon").value);
  const land = Number($("whLand").value);
  const labour = Number($("whLabour").value);
  const infra = Number($("whInfra").value);
  const expansion = Number($("whExp").value);

  if (!name) return ($("panelStatus").textContent = "Enter a candidate warehouse name.");
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return ($("panelStatus").textContent = "Enter valid warehouse coordinates.");
  }
  if (!Number.isFinite(land) || land < 0) {
    return ($("panelStatus").textContent = "Enter a valid land/lease cost.");
  }
  if ([labour, infra, expansion].some(v => !Number.isFinite(v) || v < 1 || v > 10)) {
    return ($("panelStatus").textContent = "Qualitative warehouse scores must be 1–10.");
  }

  warehouses.push({
    id: "w_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
    name, area, lat, lon, land, labour, infra, expansion,
    isSameAsHub: isAtHub(lat, lon)
  });
  $("whName").value = "";
  persist();
  renderNodes();
  $("panelStatus").textContent = `Candidate warehouse "${name}" added.`;
});

function renderNodes(winningComboIds = new Set(), winningWhIds = new Set()) {
  mapLayers.forEach(l => map.removeLayer(l));
  mapLayers = [];

  $("tabProdCount").textContent = products.length;
  $("tabSupCount").textContent = suppliers.length;
  $("tabWhCount").textContent = warehouses.length;

  const totalPairs = suppliers.length * warehouses.length;
  $("kpiPairs").textContent = totalPairs;
  $("kpiNodeCounts").textContent = `${products.length} Products • ${suppliers.length} Suppliers • ${warehouses.length} Warehouses`;

  const prevSelectedProd = $("supProduct").value;
  if (!products.length) {
    $("supProduct").innerHTML = `<option value="">-- Add a Product First --</option>`;
  } else {
    $("supProduct").innerHTML = products.map(p =>
      `<option value="${p.id}">${esc(p.code)} — ${esc(p.name)} (${p.monthlyDemand.toLocaleString("en-IN")}/mo)</option>`
    ).join("");
    if (products.some(p => p.id === prevSelectedProd)) {
      $("supProduct").value = prevSelectedProd;
    }
  }

  if (!products.length) {
    $("prodTableWrap").innerHTML = `<div class="empty-state" style="padding:14px">No sourced products added yet.</div>`;
  } else {
    $("prodTableWrap").innerHTML = `
      <table>
        <thead>
          <tr><th>SKU</th><th>Product</th><th class="num">Demand/mo</th><th class="num">Suppliers</th><th></th></tr>
        </thead>
        <tbody>
          ${products.map((p, i) => {
            const supCount = suppliers.filter(s => s.productId === p.id).length;
            return `
              <tr>
                <td><strong>${esc(p.code)}</strong></td>
                <td>${esc(p.name)}</td>
                <td class="num">${p.monthlyDemand.toLocaleString("en-IN")}</td>
                <td class="num"><span class="pill ${supCount >= 2 ? 'pill-green' : 'pill-amber'}">${supCount}</span></td>
                <td class="num"><button type="button" class="btn btn-danger btn-sm" data-del-p="${i}">&times;</button></td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    `;
  }

  if (!suppliers.length) {
    $("supTableWrap").innerHTML = `<div class="empty-state" style="padding:14px">No suppliers added yet.</div>`;
  } else {
    $("supTableWrap").innerHTML = `
      <table>
        <thead>
          <tr><th>ID</th><th>Product</th><th>Supplier</th><th class="num">Price/u</th><th class="num">SLA</th><th></th></tr>
        </thead>
        <tbody>
          ${suppliers.map((s, i) => {
            const prod = products.find(p => p.id === s.productId);
            const isWin = Array.from(winningComboIds).some(id => id.startsWith(s.id + "_"));
            return `
              <tr style="${isWin ? 'background:var(--amber-50);font-weight:600' : ''}">
                <td>S${i + 1}</td>
                <td><span class="pill pill-blue">${prod ? esc(prod.code) : 'Unlinked'}</span></td>
                <td>${esc(s.name)} ${isWin ? '<span class="pill pill-amber">Selected</span>' : ''}</td>
                <td class="num">₹${s.unitPrice}</td>
                <td class="num">${s.reliability}/10</td>
                <td class="num"><button type="button" class="btn btn-danger btn-sm" data-del-s="${i}">&times;</button></td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    `;
  }

  if (!warehouses.length) {
    $("whTableWrap").innerHTML = `<div class="empty-state" style="padding:14px">No candidate warehouses added yet.</div>`;
  } else {
    $("whTableWrap").innerHTML = `
      <table>
        <thead>
          <tr><th>ID</th><th>Warehouse / Storage Site</th><th class="num">Land ₹/sf</th><th class="num">Infra</th><th></th></tr>
        </thead>
        <tbody>
          ${warehouses.map((w, i) => {
            const win = winningWhIds.has(w.id);
            const atHub = w.isSameAsHub || isAtHub(w.lat, w.lon);
            return `
              <tr style="${win ? 'background:var(--emerald-50);font-weight:600' : ''}">
                <td>W${i + 1}</td>
                <td>
                  ${esc(w.name)}
                  ${atHub ? '<span class="pill pill-violet">At Hub</span>' : ''}
                  ${win ? '<span class="pill pill-green">Optimal</span>' : ''}
                </td>
                <td class="num">₹${w.land}</td>
                <td class="num">${w.infra}/10</td>
                <td class="num"><button type="button" class="btn btn-danger btn-sm" data-del-w="${i}">&times;</button></td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    `;
  }

  suppliers.forEach((s, i) => {
    const prod = products.find(p => p.id === s.productId);
    const isWin = Array.from(winningComboIds).some(id => id.startsWith(s.id + "_"));
    const icon = L.divIcon({
      className: "",
      html: `<div style="background:${isWin ? '#b45309' : '#d97706'};color:#fff;border:${isWin ? '3px solid #059669' : '2.5px solid #fff'};border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:11px;box-shadow:0 2px 8px rgba(0,0,0,.35)">S${i + 1}</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14]
    });
    mapLayers.push(
      L.marker([s.lat, s.lon], { icon })
        .addTo(map)
        .bindPopup(`<b>S${i + 1}: ${esc(s.name)}</b><br>Product: ${prod ? esc(prod.name) : 'N/A'}<br>Unit Price: ₹${s.unitPrice} | SLA: ${s.reliability}/10`)
    );
  });

  warehouses.forEach((w, i) => {
    const atHub = w.isSameAsHub || isAtHub(w.lat, w.lon);
    if (atHub) return;
    const win = winningWhIds.has(w.id);
    const icon = L.divIcon({
      className: "",
      html: `<div style="background:${win ? '#059669' : '#2563eb'};color:#fff;border:3px solid #fff;border-radius:50%;width:28px;height:28px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:11px;box-shadow:0 2px 8px rgba(0,0,0,.35)">W${i + 1}</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14]
    });
    mapLayers.push(
      L.marker([w.lat, w.lon], { icon })
        .addTo(map)
        .bindPopup(`<b>W${i + 1}: ${esc(w.name)}</b><br>Land: ₹${w.land}/sq.ft. (${w.area.toLocaleString("en-IN")} sf)<br>Infra: ${w.infra}/10`)
    );
  });

  $("prodTableWrap").querySelectorAll("[data-del-p]").forEach(b => {
    b.addEventListener("click", () => {
      const removed = products.splice(Number(b.dataset.delP), 1)[0];
      if (removed) {
        suppliers = suppliers.filter(s => s.productId !== removed.id);
      }
      persist();
      renderNodes();
    });
  });

  $("supTableWrap").querySelectorAll("[data-del-s]").forEach(b => {
    b.addEventListener("click", () => {
      suppliers.splice(Number(b.dataset.delS), 1);
      persist();
      renderNodes();
    });
  });

  $("whTableWrap").querySelectorAll("[data-del-w]").forEach(b => {
    b.addEventListener("click", () => {
      warehouses.splice(Number(b.dataset.delW), 1);
      persist();
      renderNodes();
    });
  });
}

// ==========================================
// WEIGHT SLIDERS
// ==========================================
function renderWeights() {
  $("weightSliders").innerHTML = criteria.map(c => `
    <div class="weight-row">
      <div class="weight-label">${c.label}<em>${c.type}</em></div>
      <input type="range" min="0" max="50" step="1" id="rng_${c.key}" value="${c.weight}">
      <div class="weight-val" id="val_${c.key}">${c.weight}%</div>
    </div>
  `).join("");

  criteria.forEach(c => {
    $("rng_" + c.key).addEventListener("input", e => {
      c.weight = Number(e.target.value);
      $("val_" + c.key).textContent = `${c.weight}%`;
      persist();
    });
  });
}

$("equalWeightsBtn").addEventListener("click", () => {
  const eq = Math.round(100 / criteria.length);
  criteria.forEach(c => { c.weight = eq; });
  renderWeights();
  persist();
});

// ==========================================
// OSRM CORRIDOR ROUTING & PARETO DETECTION
// ==========================================
function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 +
            Math.cos(lat1 * Math.PI/180) * Math.cos(lat2 * Math.PI/180) * Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function fetchRoadLeg(lat1, lon1, lat2, lon2) {
  if (Math.abs(lat1 - lat2) < 0.0005 && Math.abs(lon1 - lon2) < 0.0005) {
    return { km: 0, rawMin: 0, geom: null };
  }

  const key = `${lat1.toFixed(5)},${lon1.toFixed(5)}->${lat2.toFixed(5)},${lon2.toFixed(5)}`;
  if (routeCache.has(key)) return routeCache.get(key);

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${lon1},${lat1};${lon2},${lat2}?overview=full&geometries=geojson`;
    const r = await fetch(url);
    if (!r.ok) throw new Error("OSRM HTTP " + r.status);
    const data = await r.json();
    if (data.code !== "Ok" || !data.routes?.length) throw new Error("No route");
    const rt = data.routes[0];
    const out = {
      km: Number((rt.distance / 1000).toFixed(2)),
      rawMin: Math.round(rt.duration / 60),
      geom: rt.geometry
    };
    routeCache.set(key, out);
    return out;
  } catch (_) {
    const estKm = Number((haversineKm(lat1, lon1, lat2, lon2) * 1.25).toFixed(2));
    const out = { km: estKm, rawMin: Math.round(estKm * 1.35), geom: null };
    routeCache.set(key, out);
    return out;
  }
}

function computeParetoSet(rankedList) {
  const paretoIds = new Set();
  for (const a of rankedList) {
    const isDominated = rankedList.some(b =>
      b.id !== a.id &&
      b.totalEtaMin <= a.totalEtaMin &&
      b.landedUnitCost <= a.landedUnitCost &&
      (b.totalEtaMin < a.totalEtaMin || b.landedUnitCost < a.landedUnitCost)
    );
    if (!isDominated) {
      paretoIds.add(a.id);
    }
  }
  return paretoIds;
}

function buildParetoSvgHtml(rankedList, paretoIds) {
  const W = 680;
  const H = 260;
  const pad = { top: 22, right: 32, bottom: 42, left: 62 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const etas = rankedList.map(r => r.totalEtaMin);
  const costs = rankedList.map(r => r.landedUnitCost);

  const minEta = Math.min(...etas);
  const maxEta = Math.max(...etas);
  const etaSpan = Math.max(10, maxEta - minEta);
  const xMin = Math.max(0, minEta - etaSpan * 0.12);
  const xMax = maxEta + etaSpan * 0.14;

  const minCost = Math.min(...costs);
  const maxCost = Math.max(...costs);
  const costSpan = Math.max(2, maxCost - minCost);
  const yMin = Math.max(0, minCost - costSpan * 0.15);
  const yMax = maxCost + costSpan * 0.16;

  const scaleX = eta => pad.left + ((eta - xMin) / (xMax - xMin)) * plotW;
  const scaleY = cost => pad.top + plotH - ((cost - yMin) / (yMax - yMin)) * plotH;

  let gridSvg = "";
  for (let i = 0; i <= 4; i++) {
    const frac = i / 4;
    const yVal = yMin + frac * (yMax - yMin);
    const yPos = scaleY(yVal);
    gridSvg += `
      <line x1="${pad.left}" y1="${yPos.toFixed(1)}" x2="${W - pad.right}" y2="${yPos.toFixed(1)}" stroke="#e2e8f0" stroke-dasharray="3,3" />
      <text x="${pad.left - 8}" y="${(yPos + 4).toFixed(1)}" text-anchor="end" font-size="10.5" fill="#64748b" font-family="JetBrains Mono, monospace">₹${yVal.toFixed(0)}</text>
    `;

    const xVal = xMin + frac * (xMax - xMin);
    const xPos = scaleX(xVal);
    gridSvg += `
      <line x1="${xPos.toFixed(1)}" y1="${pad.top}" x2="${xPos.toFixed(1)}" y2="${pad.top + plotH}" stroke="#e2e8f0" stroke-dasharray="3,3" />
      <text x="${xPos.toFixed(1)}" y="${pad.top + plotH + 17}" text-anchor="middle" font-size="10.5" fill="#64748b" font-family="JetBrains Mono, monospace">${fmtTime(xVal)}</text>
    `;
  }

  const frontierPts = rankedList
    .filter(r => paretoIds.has(r.id))
    .sort((a, b) => a.totalEtaMin - b.totalEtaMin);

  const frontierPath = frontierPts.length > 1
    ? `<polyline fill="none" stroke="#059669" stroke-width="2.2" stroke-dasharray="5,4" points="${frontierPts.map(p => `${scaleX(p.totalEtaMin).toFixed(1)},${scaleY(p.landedUnitCost).toFixed(1)}`).join(" ")}" />`
    : "";

  const orderedForDraw = [...rankedList].reverse();
  const dotsSvg = orderedForDraw.map(r => {
    const rankIdx = rankedList.findIndex(x => x.id === r.id);
    const isTop = rankIdx === 0;
    const isPareto = paretoIds.has(r.id);
    const cx = scaleX(r.totalEtaMin).toFixed(1);
    const cy = scaleY(r.landedUnitCost).toFixed(1);

    const fill = isTop ? "#059669" : (isPareto ? "#2563eb" : "#94a3b8");
    const radius = isTop ? 8.5 : (isPareto ? 6.5 : 5);
    const labelText = `${r.sCode}→${r.atHub ? 'Hub' : r.wCode}`;

    return `
      <g class="pareto-node"
         data-title="${esc(r.product.code + ': ' + r.sCode + ' (' + r.supplier.name + ') → ' + (r.atHub ? 'On-Site Hub' : r.wCode + ' (' + r.warehouse.name + ')'))}"
         data-meta="Rank #${rankIdx + 1} • Landed: ₹${r.landedUnitCost.toFixed(2)}/u • ETA: ${fmtTime(r.totalEtaMin)} • TOPSIS: ${r.score.toFixed(4)}">
        <circle class="pareto-point" cx="${cx}" cy="${cy}" r="${radius}" fill="${fill}" stroke="#ffffff" stroke-width="2" />
        <text x="${cx}" y="${(Number(cy) - radius - 4).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="${isPareto ? '700' : '500'}" fill="${isTop ? '#065f46' : (isPareto ? '#1e40af' : '#64748b')}" font-family="JetBrains Mono, monospace">${labelText}</text>
      </g>
    `;
  }).join("");

  return `
    <div class="pareto-card">
      <div class="pareto-head">
        <h4>Cost vs. Predicted ETA Trade-Off (Pareto Frontier)</h4>
        <div class="pareto-legend">
          <span><i class="swatch" style="background:#059669"></i> #1 TOPSIS Winner</span>
          <span><i class="swatch" style="background:#2563eb"></i> Pareto-Optimal (${paretoIds.size})</span>
          <span><i class="swatch" style="background:#94a3b8"></i> Dominated (${rankedList.length - paretoIds.size})</span>
        </div>
      </div>
      <div class="pareto-svg-wrap" id="paretoWrap">
        <div class="pareto-tooltip" id="paretoTooltip"></div>
        <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Cost versus Predicted ETA Pareto Scatter Plot">
          ${gridSvg}
          <line x1="${pad.left}" y1="${pad.top}" x2="${pad.left}" y2="${pad.top + plotH}" stroke="#94a3b8" stroke-width="1.2" />
          <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${W - pad.right}" y2="${pad.top + plotH}" stroke="#94a3b8" stroke-width="1.2" />
          ${frontierPath}
          ${dotsSvg}
          <text x="${pad.left + plotW / 2}" y="${H - 5}" text-anchor="middle" font-size="11" font-weight="600" fill="#475569">Predicted End-to-End Transit ETA (Lower = Faster)</text>
          <text x="15" y="${pad.top + plotH / 2}" text-anchor="middle" font-size="11" font-weight="600" fill="#475569" transform="rotate(-90, 15, ${pad.top + plotH / 2})">Landed Unit Cost ₹/u (Lower = Cheaper)</text>
        </svg>
      </div>
    </div>
  `;
}

function attachParetoTooltips() {
  const wrap = $("paretoWrap");
  const tip = $("paretoTooltip");
  if (!wrap || !tip) return;

  wrap.querySelectorAll(".pareto-node").forEach(node => {
    node.addEventListener("mouseenter", () => {
      const circle = node.querySelector("circle");
      const rectWrap = wrap.getBoundingClientRect();
      const rectCircle = circle.getBoundingClientRect();
      tip.innerHTML = `<strong>${node.dataset.title}</strong><br>${node.dataset.meta}`;
      tip.style.left = `${rectCircle.left - rectWrap.left + rectCircle.width / 2}px`;
      tip.style.top = `${rectCircle.top - rectWrap.top}px`;
      tip.style.opacity = "1";
    });
    node.addEventListener("mouseleave", () => {
      tip.style.opacity = "0";
    });
  });
}

function scoreWithTopsis(combos, weights) {
  if (combos.length === 1) {
    return [{ ...combos[0], score: 1.0 }];
  }
  const m = criteria.length;
  const matrix = combos.map(c => criteria.map(k => Number(c[k.key])));

  for (let j = 0; j < m; j++) {
    const norm = Math.sqrt(matrix.reduce((sum, r) => sum + r[j]**2, 0));
    matrix.forEach(r => { r[j] = norm === 0 ? 0 : (r[j] / norm) * weights[j]; });
  }

  const idealBest = criteria.map((c, j) => {
    const col = matrix.map(r => r[j]);
    return c.type === "benefit" ? Math.max(...col) : Math.min(...col);
  });
  const idealWorst = criteria.map((c, j) => {
    const col = matrix.map(r => r[j]);
    return c.type === "benefit" ? Math.min(...col) : Math.max(...col);
  });

  return combos.map((c, i) => {
    const dPlus = Math.sqrt(matrix[i].reduce((sum, v, j) => sum + (v - idealBest[j])**2, 0));
    const dMinus = Math.sqrt(matrix[i].reduce((sum, v, j) => sum + (v - idealWorst[j])**2, 0));
    const score = (dPlus + dMinus === 0) ? 0 : dMinus / (dPlus + dMinus);
    return { ...c, score };
  }).sort((a, b) => b.score - a.score);
}

$("runAnalysisBtn").addEventListener("click", () => runAnalysis());

async function runAnalysis(selectedProductFilter = "ALL") {
  if (!products.length || !suppliers.length || !warehouses.length) {
    $("panelStatus").textContent = "Add at least 1 Product, 1 Supplier, and 1 Candidate Warehouse first.";
    return;
  }

  const productsWithSuppliers = products.filter(p => suppliers.some(s => s.productId === p.id));
  if (!productsWithSuppliers.length) {
    $("panelStatus").textContent = "Assign at least one supplier to one of your products.";
    return;
  }

  const totalWeight = criteria.reduce((s, c) => s + c.weight, 0);
  if (totalWeight <= 0) {
    $("panelStatus").textContent = "Set at least one criterion weight above 0%.";
    return;
  }
  const weights = criteria.map(c => c.weight / totalWeight);

  $("evalBadge").textContent = "Routing Corridors...";
  $("panelStatus").textContent = `Computing OSRM road distances & ETAs across ${productsWithSuppliers.length} products...`;

  const buffer = Number($("fleetProfile").value) || 1.12;
  const externalDwell = Math.max(0, Number($("dockDwell").value) || 0);
  const hubDirectDwell = Math.max(0, Number($("hubDirectDwell").value) || 0);
  const horizonYears = Math.max(1, Number($("planningYears").value) || 5);

  const outLegs = new Map();
  for (const w of warehouses) {
    const atHub = w.isSameAsHub || isAtHub(w.lat, w.lon);
    if (atHub) {
      outLegs.set(w.id, { km: 0, rawMin: 0, geom: null });
    } else {
      outLegs.set(w.id, await fetchRoadLeg(w.lat, w.lon, hubPoint.lat, hubPoint.lng));
    }
  }

  const allCombos = [];
  for (let si = 0; si < suppliers.length; si++) {
    const s = suppliers[si];
    const prod = products.find(p => p.id === s.productId);
    if (!prod) continue;

    for (let wi = 0; wi < warehouses.length; wi++) {
      const w = warehouses[wi];
      const atHub = w.isSameAsHub || isAtHub(w.lat, w.lon);
      const inLeg = await fetchRoadLeg(s.lat, s.lon, w.lat, w.lon);
      const outLeg = outLegs.get(w.id);

      const totalKm = Number((inLeg.km + outLeg.km).toFixed(2));
      const inEta = Math.round(inLeg.rawMin * buffer);
      const outEta = atHub ? 0 : Math.round(outLeg.rawMin * buffer);
      const dwellUsed = atHub ? hubDirectDwell : externalDwell;
      const totalEtaMin = inEta + outEta + dwellUsed;

      const unitFreight = Number((totalKm * prod.freightRate).toFixed(2));
      const landedUnitCost = Number((s.unitPrice + unitFreight).toFixed(2));
      const annualFreight = unitFreight * prod.monthlyDemand * 12;
      const annualLanded = landedUnitCost * prod.monthlyDemand * 12;

      allCombos.push({
        id: `${s.id}_${w.id}`,
        product: prod,
        sCode: `S${si + 1}`,
        wCode: `W${wi + 1}`,
        supplier: s,
        warehouse: w,
        atHub,
        inKm: inLeg.km,
        outKm: outLeg.km,
        totalKm,
        inEta,
        outEta,
        dwellUsed,
        totalEtaMin,
        unitFreight,
        landedUnitCost,
        whLand: w.land,
        supReliability: s.reliability,
        whInfra: w.infra,
        whLabour: w.labour,
        whExpansion: w.expansion,
        annualFreight,
        annualLanded,
        inGeom: inLeg.geom,
        outGeom: outLeg.geom
      });
    }
  }

  const perProductWinners = [];
  const allRanked = [];

  for (const prod of productsWithSuppliers) {
    const prodCombos = allCombos.filter(c => c.product.id === prod.id);
    const rankedProd = scoreWithTopsis(prodCombos, weights);
    perProductWinners.push({
      product: prod,
      best: rankedProd[0],
      runnerUp: rankedProd[1] || null,
      optionsCount: rankedProd.length
    });
    allRanked.push(...rankedProd);
  }

  const totalAnnualLanded = perProductWinners.reduce((sum, x) => sum + x.best.annualLanded, 0);
  const totalAnnualFreight = perProductWinners.reduce((sum, x) => sum + x.best.annualFreight, 0);
  const avgOptimalEta = perProductWinners.reduce((sum, x) => sum + x.best.totalEtaMin, 0) / perProductWinners.length;

  const uniqueWinningWarehouses = new Map();
  perProductWinners.forEach(x => uniqueWinningWarehouses.set(x.best.warehouse.id, x.best.warehouse));
  const totalWarehouseCapex = Array.from(uniqueWinningWarehouses.values())
    .reduce((sum, w) => sum + (w.land * w.area), 0);
  const networkHorizonTCO = totalWarehouseCapex + (totalAnnualLanded * horizonYears);

  const hubWinCount = perProductWinners.filter(x => x.best.atHub).length;
  const primaryWhNames = Array.from(uniqueWinningWarehouses.values())
    .map(w => w.isSameAsHub || isAtHub(w.lat, w.lon) ? "On-Site Hub (H)" : w.name)
    .join(" + ");

  $("kpiBestPair").textContent = primaryWhNames;
  $("kpiBestScore").textContent = `${hubWinCount}/${perProductWinners.length} products stored directly at Hub`;
  $("kpiBestEta").textContent = fmtTime(avgOptimalEta);
  $("kpiBestClock").textContent = `Avg. across ${perProductWinners.length} sourced SKU(s)`;
  $("kpiBestCost").textContent = `₹${(totalAnnualLanded / 10000000).toFixed(2)} Cr/yr`;
  $("kpiAnnualSpend").textContent = `₹${(totalAnnualFreight / 100000).toFixed(2)} L/yr freight`;

  const winningComboIds = new Set(perProductWinners.map(x => x.best.id));
  const winningWhIds = new Set(uniqueWinningWarehouses.keys());
  renderNodes(winningComboIds, winningWhIds);

  allCombos.forEach(r => {
    const isWin = winningComboIds.has(r.id);
    if (r.inGeom) {
      mapLayers.push(L.geoJSON(r.inGeom, {
        style: {
          color: isWin ? "#d97706" : "#cbd5e1",
          weight: isWin ? 4.5 : 1.5,
          opacity: isWin ? 0.92 : 0.35,
          dashArray: isWin ? "8, 6" : "4, 6"
        }
      }).addTo(map));
    }
    if (r.outGeom) {
      mapLayers.push(L.geoJSON(r.outGeom, {
        style: {
          color: isWin ? "#059669" : "#94a3b8",
          weight: isWin ? 4.5 : 1.5,
          opacity: isWin ? 0.92 : 0.35
        }
      }).addTo(map));
    }
  });

  const boundsGroup = L.featureGroup([hubMarker, ...mapLayers]);
  if (boundsGroup.getLayers().length > 0) {
    map.fitBounds(boundsGroup.getBounds().pad(0.15));
  }

  const activeFilter = (selectedProductFilter !== "ALL" && productsWithSuppliers.some(p => p.id === selectedProductFilter))
    ? selectedProductFilter
    : productsWithSuppliers[0].id;

  const activeProductObj = productsWithSuppliers.find(p => p.id === activeFilter);
  const inspectedList = scoreWithTopsis(
    allCombos.filter(c => c.product.id === activeFilter),
    weights
  );
  const paretoIds = computeParetoSet(inspectedList);

  window.lastAllRanked = allRanked;
  window.lastPerProductWinners = perProductWinners;

  $("resultsContainer").innerHTML = `
    <div class="winner-hero">
      <div class="winner-hero-top">
        <div>
          <span class="pill pill-green">Optimal Multi-Product Sourcing &amp; Storage Plan</span>
          <h3>${perProductWinners.length} Sourced Product(s) &rarr; ${primaryWhNames}</h3>
        </div>
        <div style="text-align:right">
          <small style="color:#065f46;font-weight:600">${horizonYears}-Yr Network TCO</small>
          <div style="font-size:20px;font-weight:800;color:#059669;font-family:'JetBrains Mono',monospace">₹${(networkHorizonTCO / 10000000).toFixed(2)} Cr</div>
        </div>
      </div>

      <div class="winner-stats">
        <div class="stat-tile">
          <small>On-Site Hub SKUs</small>
          <strong>${hubWinCount} of ${perProductWinners.length} SKUs</strong>
        </div>
        <div class="stat-tile">
          <small>Annual Freight Spend</small>
          <strong>₹${(totalAnnualFreight / 100000).toFixed(2)} L/yr</strong>
        </div>
        <div class="stat-tile">
          <small>Avg. Door-to-Hub ETA</small>
          <strong>${fmtTime(avgOptimalEta)}</strong>
        </div>
        <div class="stat-tile">
          <small>Facility Capex / Lease</small>
          <strong>₹${(totalWarehouseCapex / 10000000).toFixed(2)} Cr</strong>
        </div>
      </div>
    </div>

    <h4 style="margin:0 0 8px;font-size:13px;color:var(--navy-900)">Best Supplier &amp; Storage Decision by Product (BOM Summary)</h4>
    <div style="overflow-x:auto;margin-bottom:16px">
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Optimal Supplier</th>
            <th>Optimal Storage Site</th>
            <th class="num">Total km</th>
            <th class="num">Pred. ETA</th>
            <th class="num">Landed ₹/u</th>
            <th class="num">Annual Spend</th>
          </tr>
        </thead>
        <tbody>
          ${perProductWinners.map(w => `
            <tr style="background:#f8fafc">
              <td><strong>${esc(w.product.code)}</strong><br><small style="color:var(--muted)">${esc(w.product.name)}</small></td>
              <td>${w.best.sCode} (${esc(w.best.supplier.name)})</td>
              <td>
                ${w.best.atHub
                  ? '<span class="pill pill-violet">On-Site Hub (H)</span>'
                  : `${w.best.wCode} (${esc(w.best.warehouse.name)})`}
              </td>
              <td class="num">${w.best.totalKm.toFixed(1)}</td>
              <td class="num">${fmtTime(w.best.totalEtaMin)}</td>
              <td class="num">₹${w.best.landedUnitCost.toFixed(2)}</td>
              <td class="num"><strong>₹${(w.best.annualLanded / 100000).toFixed(2)} L</strong></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>

    <div class="filter-bar">
      <label for="inspectProductSelect">Inspect Detailed Trade-Offs &amp; Pareto Frontier for:</label>
      <select id="inspectProductSelect">
        ${productsWithSuppliers.map(p =>
          `<option value="${p.id}" ${p.id === activeFilter ? "selected" : ""}>${esc(p.code)} — ${esc(p.name)} (${suppliers.filter(s => s.productId === p.id).length} suppliers)</option>`
        ).join("")}
      </select>
    </div>

    ${buildParetoSvgHtml(inspectedList, paretoIds)}

    <div style="overflow-x:auto">
      <table>
        <thead>
          <tr>
            <th>Rank</th>
            <th>Corridor for ${esc(activeProductObj.code)}</th>
            <th>Frontier</th>
            <th class="num">In + Out km</th>
            <th class="num">Pred. ETA</th>
            <th class="num">Landed ₹/u</th>
            <th class="num">TOPSIS</th>
          </tr>
        </thead>
        <tbody>
          ${inspectedList.map((r, idx) => {
            const isPareto = paretoIds.has(r.id);
            return `
              <tr style="${idx === 0 ? 'background:#ecfdf5;font-weight:600' : ''}">
                <td>#${idx + 1}</td>
                <td>
                  ${r.sCode} (${esc(r.supplier.name)}) &rarr;
                  ${r.atHub ? '<span class="pill pill-violet">On-Site Hub (H)</span>' : `${r.wCode} (${esc(r.warehouse.name)})`}
                </td>
                <td>${idx === 0 ? '<span class="pill pill-green">#1 Winner</span>' : (isPareto ? '<span class="pill pill-blue">Pareto</span>' : '<span style="color:var(--muted);font-size:11px">Dominated</span>')}</td>
                <td class="num">${r.inKm.toFixed(1)} + ${r.outKm.toFixed(1)}</td>
                <td class="num">${fmtTime(r.totalEtaMin)}</td>
                <td class="num">₹${r.landedUnitCost.toFixed(2)}</td>
                <td class="num"><strong>${r.score.toFixed(4)}</strong></td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    </div>

    <div class="ai-panel">
      <h4>Executive AI Multi-Product &amp; On-Site Hub Synthesis</h4>
      <ul>
        <li>
          <strong>On-Site Hub vs. External Warehousing:</strong> ${hubWinCount > 0
            ? `Storing inventory directly at <strong>Your Hub (H)</strong> wins for <strong>${hubWinCount} of ${perProductWinners.length} product(s)</strong>, eliminating outbound W&rarr;H leg freight and cutting cross-dock turnaround to ${hubDirectDwell} mins.`
            : `External regional warehousing outperforms on-site Hub storage across your current BOM due to lower facility lease rates or strategic consolidation proximity to suppliers.`}
        </li>
        <li>
          <strong>Per-Product Supplier Selection:</strong> ${perProductWinners.map(w =>
            `For <strong>${esc(w.product.name)}</strong>, <strong>${esc(w.best.supplier.name)} (${w.best.sCode})</strong> via <strong>${w.best.atHub ? 'On-Site Hub' : esc(w.best.warehouse.name)}</strong> delivers ₹${w.best.landedUnitCost.toFixed(2)}/unit in ${fmtTime(w.best.totalEtaMin)}.`
          ).join(" ")}
        </li>
        <li>
          <strong>Pareto Frontier Insight (${esc(activeProductObj.code)}):</strong> Out of ${inspectedList.length} supplier-storage combinations for ${esc(activeProductObj.name)}, <strong>${paretoIds.size} non-dominated option(s)</strong> lie on the Cost–ETA Pareto frontier.
        </li>
      </ul>
    </div>
  `;

  $("inspectProductSelect").addEventListener("change", e => {
    runAnalysis(e.target.value);
  });

  attachParetoTooltips();
  $("evalBadge").textContent = `${perProductWinners.length} Products Optimized`;
  $("panelStatus").textContent = `Evaluated ${allCombos.length} total product-supplier-warehouse corridors across ${perProductWinners.length} products.`;
  persist();
}

// ==========================================
// MULTI-PRODUCT DEMO LOADER, PERSISTENCE & EXPORT
// ==========================================
$("loadSampleBtn").addEventListener("click", () => {
  hubPoint = { name: "Chennai Guindy Manufacturing Hub (H)", lat: 13.0067, lng: 80.2206 };

  products = [
    { id: "p_demo_1", code: "SKU-CAST", name: "Precision Aluminum Castings", monthlyDemand: 12000, freightRate: 0.90 },
    { id: "p_demo_2", code: "SKU-ELEC", name: "EV Wiring Harnesses", monthlyDemand: 8000, freightRate: 0.55 },
    { id: "p_demo_3", code: "SKU-FAST", name: "High-Tensile Fastener Kits", monthlyDemand: 20000, freightRate: 0.35 }
  ];

  suppliers = [
    { id: "s_demo_1", productId: "p_demo_1", name: "Hosur Die-Cast Works", unitPrice: 410, lat: 12.7409, lng: 77.8253, reliability: 9 },
    { id: "s_demo_2", productId: "p_demo_1", name: "Ranipet Foundry Corp", unitPrice: 436, lat: 12.9275, lng: 79.3330, reliability: 8 },
    { id: "s_demo_3", productId: "p_demo_2", name: "Oragadam Harness Tech", unitPrice: 285, lat: 12.8384, lng: 79.9517, reliability: 9 },
    { id: "s_demo_4", productId: "p_demo_2", name: "Vellore Auto Electronics", unitPrice: 272, lat: 12.9165, lng: 79.1325, reliability: 7 },
    { id: "s_demo_5", productId: "p_demo_3", name: "Gummidipoondi Fasteners", unitPrice: 92, lat: 13.4068, lng: 80.1112, reliability: 8 }
  ];

  warehouses = [
    { id: "w_demo_hub", name: "On-Site Hub Storage (Chennai Guindy)", area: 30000, lat: 13.0067, lon: 80.2206, land: 0, labour: 9, infra: 9, expansion: 6, isSameAsHub: true },
    { id: "w_demo_1", name: "Sriperumbudur Logistics Park", area: 30000, lat: 12.9698, lon: 79.9462, land: 1450, labour: 8, infra: 9, expansion: 8, isSameAsHub: false },
    { id: "w_demo_2", name: "Red Hills North Depot", area: 30000, lat: 13.1912, lon: 80.1844, land: 1300, labour: 7, infra: 7, expansion: 7, isSameAsHub: false }
  ];

  updateHubUI();
  renderNodes();
  persist();
  runAnalysis("p_demo_1");
});

$("clearAllBtn").addEventListener("click", () => {
  if (!confirm("Reset all products, suppliers, candidate warehouses, and analysis results?")) return;
  products = [];
  suppliers = [];
  warehouses = [];
  routeCache.clear();
  window.lastAllRanked = null;
  window.lastPerProductWinners = null;
  if (cogMarker) { map.removeLayer(cogMarker); cogMarker = null; }
  persist();
  renderNodes();
  $("kpiBestPair").textContent = "Pending Analysis";
  $("kpiBestScore").textContent = "Run evaluation to rank";
  $("kpiBestEta").textContent = "--";
  $("kpiBestCost").textContent = "--";
  $("resultsContainer").innerHTML = `<div class="empty-state">Workspace reset. Add products, suppliers, and storage locations to begin.</div>`;
});

$("exportCsvBtn").addEventListener("click", () => {
  const ranked = window.lastAllRanked || [];
  if (!ranked.length) {
    $("panelStatus").textContent = "Run the multi-product analysis before exporting CSV.";
    return;
  }
  const headers = [
    "product_code","product_name","monthly_demand","rank_within_product",
    "supplier_code","supplier_name","warehouse_code","warehouse_name","stored_at_hub",
    "inbound_km","outbound_km","total_km","total_eta_min",
    "material_price_inr","unit_freight_inr","landed_unit_cost_inr",
    "annual_freight_inr","annual_landed_inr","topsis_score"
  ];
  const rows = ranked.map((r, idx) => [
    r.product.code, r.product.name, r.product.monthlyDemand, idx + 1,
    r.sCode, r.supplier.name, r.wCode, r.warehouse.name, r.atHub ? "Yes" : "No",
    r.inKm, r.outKm, r.totalKm, r.totalEtaMin,
    r.supplier.unitPrice, r.unitFreight, r.landedUnitCost,
    Math.round(r.annualFreight), Math.round(r.annualLanded), r.score.toFixed(4)
  ]);
  const csv = [headers, ...rows]
    .map(row => row.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = "warehouseiq_multiproduct_report.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    if (saved.hubPoint) hubPoint = saved.hubPoint;
    if (Array.isArray(saved.products)) products = saved.products;
    if (Array.isArray(saved.suppliers)) suppliers = saved.suppliers;
    if (Array.isArray(saved.warehouses)) warehouses = saved.warehouses;
    if (saved.weights) {
      criteria.forEach(c => {
        if (Number.isFinite(saved.weights[c.key])) c.weight = saved.weights[c.key];
      });
    }
  } catch (_) {}
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    hubPoint,
    products,
    suppliers,
    warehouses,
    weights: Object.fromEntries(criteria.map(c => [c.key, c.weight]))
  }));
}

load();
updateHubUI();
renderWeights();
renderNodes();
setTimeout(() => map.invalidateSize(), 250);
})();
