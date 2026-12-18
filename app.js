/* Powder Day Map — live snow depth + 3-day snowfall via Open-Meteo */

"use strict";

/* name, region, lat, lon, site (official resort / ski-area website) */
const RESORTS = [
  // North America
  { name: "Whistler Blackcomb", region: "Canada · BC",       lat: 50.116,  lon: -122.957, site: "https://www.whistlerblackcomb.com" },
  { name: "Lake Louise",        region: "Canada · Alberta",  lat: 51.425,  lon: -116.135, site: "https://www.skilouise.com" },
  { name: "Vail",               region: "USA · Colorado",    lat: 39.631,  lon: -106.372, site: "https://www.vail.com" },
  { name: "Aspen Snowmass",     region: "USA · Colorado",    lat: 39.209,  lon: -106.949, site: "https://www.aspensnowmass.com" },
  { name: "Park City",          region: "USA · Utah",        lat: 40.646,  lon: -111.508, site: "https://www.parkcitymountain.com" },
  { name: "Jackson Hole",       region: "USA · Wyoming",     lat: 43.601,  lon: -110.737, site: "https://www.jacksonhole.com" },
  { name: "Mammoth Mountain",   region: "USA · California",  lat: 37.651,  lon: -119.021, site: "https://www.mammothmountain.com" },
  { name: "Stowe",              region: "USA · Vermont",     lat: 44.534,  lon: -72.787,  site: "https://www.stowemt.com" },
  // Michigan
  { name: "Mount Bohemia",      region: "USA · Michigan",    lat: 47.390,  lon: -88.005,  site: "https://www.mtbohemia.com" },
  { name: "Boyne Highlands",    region: "USA · Michigan",    lat: 45.469,  lon: -84.925,  site: "https://www.highlandsharborsprings.com" },
  { name: "Boyne Mountain",     region: "USA · Michigan",    lat: 45.168,  lon: -84.934,  site: "https://www.boynemountain.com" },
  { name: "Shanty Creek",       region: "USA · Michigan",    lat: 44.958,  lon: -85.186,  site: "https://www.shantycreek.com" },
  { name: "Mt. Brighton",       region: "USA · Michigan",    lat: 42.530,  lon: -83.800,  site: "https://www.mtbrighton.com" },
  { name: "Pine Knob",          region: "USA · Michigan",    lat: 42.745,  lon: -83.385,  site: "https://www.pineknob.com" },
  // Alps
  { name: "Chamonix",           region: "France",            lat: 45.924,  lon: 6.873,    site: "https://www.chamonix.com" },
  { name: "Val Thorens",        region: "France",            lat: 45.298,  lon: 6.581,    site: "https://www.valthorens.com" },
  { name: "Verbier",            region: "Switzerland",       lat: 46.096,  lon: 7.317,    site: "https://www.verbier.ch" },
  { name: "Zermatt",            region: "Switzerland",       lat: 46.021,  lon: 7.749,    site: "https://www.matterhornparadise.ch" },
  { name: "St. Anton",          region: "Austria",           lat: 47.129,  lon: 10.264,   site: "https://www.stantonamarlberg.com" },
  { name: "Cortina d’Ampezzo",  region: "Italy",             lat: 46.540,  lon: 12.136,   site: "https://www.cortina-dampezzo.info" },
  // Nordics
  { name: "Hemsedal",           region: "Norway",            lat: 60.863,  lon: 8.183,    site: "https://www.hemsedal.com" },
  { name: "Åre",                region: "Sweden",            lat: 63.398,  lon: 13.102,   site: "https://www.skistar.com/en/are/" },
  // Japan
  { name: "Niseko",             region: "Japan · Hokkaido",  lat: 42.805,  lon: 140.686,  site: "https://www.niseko.ne.jp/en/" },
  { name: "Rusutsu",            region: "Japan · Hokkaido",  lat: 42.604,  lon: 140.993,  site: "https://rusutsu.com/en/" },
  { name: "Hakuba",             region: "Japan · Honshu",    lat: 36.698,  lon: 137.793,  site: "https://www.hakubavalley.com/en/" },
  // Rest of the world
  { name: "Gulmarg",            region: "India · Kashmir",   lat: 34.048,  lon: 74.380,   site: "https://www.jktourism.jk.gov.in" },
  { name: "Treble Cone",        region: "New Zealand",       lat: -44.600, lon: 169.145,  site: "https://www.treblecone.com" },
  { name: "The Remarkables",    region: "New Zealand",       lat: -44.983, lon: 168.822,  site: "https://www.theremarkables.co.nz" },
  { name: "Bariloche",          region: "Argentina",         lat: -41.157, lon: -71.528,  site: "https://www.catedralaltapatagonia.com" },
  { name: "Las Leñas",          region: "Argentina",         lat: -35.139, lon: -70.290,  site: "https://www.laslenas.com" },
  { name: "Valle Nevado",       region: "Chile",             lat: -33.348, lon: -70.245,  site: "https://www.vallenevado.com" },
];

const GRADE_LABEL = { good: "Great powder", okay: "Decent", poor: "Poor", none: "No data yet" };
const DAY_NAMES = ["Today", "Tomorrow", "Day 3"];

const map = L.map("map", {
  worldCopyJump: true,
  zoomControl: false,
  attributionControl: true,
}).setView([38, 5], 2);

L.control.zoom({ position: "bottomright" }).addTo(map);

L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 12,
  minZoom: 2,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
}).addTo(map);

const statusEl = document.getElementById("status");

function showStatus(text, kind, retry) {
  statusEl.hidden = false;
  statusEl.className = "status " + kind;
  statusEl.innerHTML = "";
  statusEl.append(document.createTextNode(text));
  if (retry) {
    const b = document.createElement("button");
    b.textContent = "Try again";
    b.addEventListener("click", () => loadSnow());
    statusEl.append(b);
  }
}

/* ---------- powder grade ---------- */

/* Score = new snow + base depth, then penalties for warm (wet) snow and wind. */
function gradeInfo(d) {
  if (!d || d.depthCm == null || d.snow3Cm == null) {
    return { grade: "none", score: -Infinity, notes: [] };
  }
  let score = d.snow3Cm * 1.5 + Math.min(d.depthCm, 100) * 0.3;
  const notes = [];

  const t = d.tempNow != null ? d.tempNow : d.tMax;
  if (t != null && t > 1) {
    score -= Math.min((t - 1) * 3, 15);
    notes.push(t >= 5 ? "Warm, wet snow lowers the score" : "Mild temps, heavier snow");
  }
  if (d.windKmh != null && d.windKmh > 30) {
    score -= Math.min((d.windKmh - 30) * 0.4, 12);
    notes.push(d.windKmh >= 55 ? "Strong wind lowers the score" : "Windy — lowers the score");
  }

  let grade = "okay";
  if (score >= 32) grade = "good";
  else if (score < 13.5) grade = "poor";
  return { grade, score, notes };
}

/* ---------- markers ---------- */

/* One popup at a time, opened by us at the marker's current on-screen
   position. Auto-pan is off — fitPopup() below places the view instead,
   so the marker and the whole popup are always kept on screen. */
let popup = null;
let openIndex = null;
let latestData = null;

/* Cap the popup to what fits in the visible map; anything taller scrolls
   inside the popup instead of pushing its marker off the edge. */
function popupMaxHeight() {
  return Math.max(150, map.getSize().y - 135);
}

function openResort(i) {
  const r = RESORTS[i];
  if (popup) popup.close();
  spreadMarkers(); // settle marker positions before measuring anything
  const p = L.popup({
    className: "pd-popup",
    maxWidth: 320,
    maxHeight: popupMaxHeight(),
    autoPan: false,
  });
  p.on("remove", () => { if (popup === p) openIndex = null; });
  p.setLatLng(markers[i].getLatLng());
  p.setContent(makePopup(r, latestData ? latestData[i] : null));
  p.openOn(map);
  popup = p;
  openIndex = i;
  capPopupHeight();
  fitPopup();
}

/* Enforce the height cap on the content node ourselves as well, so the
   popup can never outgrow the map whatever the browser does with the
   maxHeight option. */
function capPopupHeight() {
  if (!popup) return;
  const el = popup.getElement ? popup.getElement() : popup._container;
  const node = el && el.querySelector(".leaflet-popup-content");
  if (node) {
    node.style.maxHeight = popupMaxHeight() + "px";
    node.style.overflowY = "auto";
  }
}

/* Pan the map so the open popup AND its marker are both fully inside the
   map with a little breathing room. If both cannot fit (a map shorter
   than the capped popup — rare), the marker wins and the popup scrolls
   inside itself. Measured from the real on-screen boxes, so it lands
   right on desktop and phone alike. */
function fitPopup() {
  if (!popup || !popup.isOpen() || openIndex == null) return;
  const markerEl = markers[openIndex].getElement();
  const popupEl = popup.getElement ? popup.getElement() : popup._container;
  const mapEl = map.getContainer();
  if (!markerEl || !popupEl || !mapEl) return;

  const origin = mapEl.getBoundingClientRect();
  const size = map.getSize();
  const box = (el) => {
    const b = el.getBoundingClientRect();
    return {
      x0: b.left - origin.left, y0: b.top - origin.top,
      x1: b.right - origin.left, y1: b.bottom - origin.top,
    };
  };
  const m = box(markerEl);
  const pu = box(popupEl);

  const PAD = 12;
  const vx0 = PAD, vy0 = PAD, vx1 = size.x - PAD, vy1 = size.y - PAD;
  const shiftToFit = (b) => {
    let dx = 0, dy = 0;
    if (b.x0 < vx0) dx = vx0 - b.x0;
    else if (b.x1 > vx1) dx = vx1 - b.x1;
    if (b.y0 < vy0) dy = vy0 - b.y0;
    else if (b.y1 > vy1) dy = vy1 - b.y1;
    return [dx, dy];
  };

  const union = {
    x0: Math.min(m.x0, pu.x0), y0: Math.min(m.y0, pu.y0),
    x1: Math.max(m.x1, pu.x1), y1: Math.max(m.y1, pu.y1),
  };
  let [dx, dy] = shiftToFit(union);
  // if the union is too big for the map, keep the marker on screen and
  // let the popup clip (its inside scrolls)
  if (m.x0 + dx < vx0 || m.x1 + dx > vx1 || m.y0 + dy < vy0 || m.y1 + dy > vy1) {
    [dx, dy] = shiftToFit(m);
  }
  if (dx || dy) map.panBy([-dx, -dy]); // panBy moves the view; content moves opposite
}

const markers = RESORTS.map((r, i) => {
  const icon = L.divIcon({
    className: "pd-marker-wrap",
    html: '<div class="pd-marker none" role="img" aria-label="' +
          r.name + '">🎿</div>',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
  const m = L.marker([r.lat, r.lon], { icon, riseOnHover: true }).addTo(map);
  m.bindTooltip(r.name, { direction: "top", offset: [0, -18], className: "pd-tip" });
  m.on("click", () => {
    if (map.getZoom() < 6) focusResort(i);
    else openResort(i);
  });
  return m;
});

/* Markers whose true positions land too close together at the current zoom
   are spread apart in screen space (38px between centres, so each 34px
   marker is individually tappable). The whole marker is moved — element,
   tooltip and tap area together — so what you see is what you tap, and
   each name tooltip sits over its own circle. The spread is recomputed
   from the resorts' real coordinates every time, and zoomed in it shrinks
   to nothing, so markers sit on their true positions. */
const MIN_MARKER_PX = 38;

function spreadMarkers() {
  const pts = RESORTS.map((r, i) => {
    const p = map.latLngToLayerPoint([r.lat, r.lon]);
    return { i, x: p.x, y: p.y };
  });
  for (let iter = 0; iter < 400; iter++) {
    let moved = false;
    for (let a = 0; a < pts.length; a++) {
      for (let b = a + 1; b < pts.length; b++) {
        const A = pts[a], B = pts[b];
        let dx = B.x - A.x, dy = B.y - A.y;
        let d = Math.sqrt(dx * dx + dy * dy);
        if (d >= MIN_MARKER_PX) continue;
        if (d < 0.001) {
          // exactly coincident: push along a deterministic spread direction
          const ang = a * 2.399963 + b * 0.7;
          dx = Math.cos(ang); dy = Math.sin(ang); d = 1;
        }
        const push = (MIN_MARKER_PX - d) / 2 + 0.5;
        const ux = dx / d, uy = dy / d;
        A.x -= ux * push; A.y -= uy * push;
        B.x += ux * push; B.y += uy * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  pts.forEach((p) => {
    markers[p.i].setLatLng(map.layerPointToLatLng([p.x, p.y]));
  });
}

spreadMarkers();
map.on("zoom zoomend", spreadMarkers);
map.on("resize", () => {
  spreadMarkers();
  if (popup && popup.isOpen() && openIndex != null) {
    popup.options.maxHeight = popupMaxHeight();
    popup.setContent(makePopup(RESORTS[openIndex], latestData ? latestData[openIndex] : null));
    capPopupHeight();
    popup.update();
    fitPopup();
  }
});


function makePopup(r, data) {
  const wrap = document.createElement("div");

  const h = document.createElement("h2");
  h.textContent = r.name;
  const reg = document.createElement("p");
  reg.className = "pd-region";
  reg.textContent = r.region;

  wrap.append(h, reg);

  if (data) {
    const info = gradeInfo(data);
    const grade = info.grade;
    const g = document.createElement("span");
    g.className = "pd-grade " + grade;
    g.textContent = GRADE_LABEL[grade];
    wrap.append(g);

    if (info.notes.length) {
      const why = document.createElement("p");
      why.className = "pd-why";
      why.textContent = info.notes.join(" · ");
      wrap.append(why);
    }

    const cm = (v) => (v == null ? "–" : Math.round(v) + " cm");
    const deg = (v) => (v == null ? "–" : Math.round(v) + "°C");
    const wind = (v) => (v == null ? "–" : Math.round(v) + " km/h");
    const rows = document.createElement("table");
    rows.className = "pd-rows";
    rows.innerHTML =
      "<tr><td>Snow depth</td><td>" + cm(data.depthCm) + "</td></tr>" +
      "<tr><td>3-day snowfall</td><td>" + cm(data.snow3Cm) + "</td></tr>" +
      "<tr><td>Now</td><td>" + deg(data.tempNow) + " · wind " + wind(data.windKmh) + "</td></tr>" +
      "<tr><td>Today’s high</td><td>" + deg(data.tMax) + "</td></tr>";
    wrap.append(rows);

    const days = document.createElement("div");
    days.className = "pd-days";
    data.daily.forEach((d, i) => {
      const row = document.createElement("div");
      row.className = "pd-day";
      const label = document.createElement("span");
      label.textContent = DAY_NAMES[i] + " · " + d.date;
      const val = document.createElement("b");
      val.textContent = fmtSnow(d.snow);
      row.append(label, val);
      days.append(row);
    });
    wrap.append(days);
  } else {
    const loading = document.createElement("p");
    loading.style.cssText = "font-size:13px;color:var(--ink-soft);margin:4px 0";
    loading.textContent = "Fetching latest snow…";
    wrap.append(loading);
  }

  /* Lift status: no free live feed exists, so be honest and link to the resort. */
  const lift = document.createElement("p");
  lift.className = "pd-lift";
  const liftB = document.createElement("b");
  liftB.textContent = "Lift status: ";
  lift.append(liftB, document.createTextNode("unavailable, check resort site · "));
  const a = document.createElement("a");
  a.href = r.site;
  a.target = "_blank";
  a.rel = "noopener";
  a.textContent = "Resort website ↗";
  lift.append(a);
  wrap.append(lift);

  const src = document.createElement("p");
  src.className = "pd-src";
  src.textContent = "Live data: Open-Meteo · updated " + (data ? data.updated : "…");
  wrap.append(src);

  return wrap;
}

function fmtSnow(cm) {
  if (cm == null) return "–";
  cm = Math.round(cm);
  if (cm <= 0) return "No new snow";
  return "+" + cm + " cm snow";
}

/* ---------- data ---------- */

const CACHE_KEY = "powder-day-map-v3"; // v3: dates now formatted in the resort's timezone

function buildUrl() {
  const lats = RESORTS.map((r) => r.lat).join(",");
  const lons = RESORTS.map((r) => r.lon).join(",");
  return (
    "https://api.open-meteo.com/v1/forecast" +
    "?latitude=" + lats + "&longitude=" + lons +
    "&hourly=snow_depth" +
    "&current=temperature_2m,wind_speed_10m" +
    "&daily=snowfall_sum,temperature_2m_max" +
    "&forecast_days=3&timezone=auto&timeformat=unixtime"
  );
}

function parseLocation(loc) {
  const nowSec = Math.floor(Date.now() / 1000);
  let idx = 0;
  const times = loc.hourly.time;
  for (let i = 0; i < times.length; i++) {
    if (times[i] <= nowSec) idx = i;
    else break;
  }
  // Open-Meteo returns snow_depth in metres and snowfall in cm
  const rawDepth = loc.hourly.snow_depth[idx];
  const depthCm = rawDepth == null ? null : rawDepth * 100;

  const snow3Cm = loc.daily.snowfall_sum.reduce((a, b) => a + (b || 0), 0);

  // Daily entries are midnight at the resort, returned as UTC unix seconds.
  // Shift by the resort's UTC offset and format in UTC so the date shown is
  // the resort's calendar date, not the visitor's.
  const utcOffset = loc.utc_offset_seconds || 0;
  const fmtDate = (unixSec) => {
    const d = new Date((unixSec + utcOffset) * 1000);
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
  };

  const cur = loc.current || {};
  const tempNow = cur.temperature_2m != null ? cur.temperature_2m : null;
  const windKmh = cur.wind_speed_10m != null ? cur.wind_speed_10m : null;

  return {
    depthCm,
    snow3Cm,
    tempNow,
    windKmh,
    tMax: loc.daily.temperature_2m_max[0],
    daily: loc.daily.time.map((t, i) => ({
      date: fmtDate(t),
      snow: loc.daily.snowfall_sum[i],
    })),
    updated: new Date().toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }),
  };
}

async function loadSnow() {
  statusEl.hidden = true;
  showStatus("Checking snow conditions…", "info");

  let json;
  try {
    const res = await fetch(buildUrl());
    if (!res.ok) throw new Error("Weather service said " + res.status);
    json = await res.json();
  } catch (err) {
    const cached = readCache();
    if (cached) {
      applyData(cached);
      showStatus("No signal — showing last known snow.", "info", true);
    } else {
      showStatus("Couldn’t reach the weather service. " + err.message, "err", true);
    }
    return;
  }

  const results = Array.isArray(json) ? json : [json];
  const data = RESORTS.map(() => null);
  results.forEach((loc, i) => {
    if (i >= data.length) return;
    try { data[i] = parseLocation(loc); }
    catch (e) { data[i] = null; }
  });

  applyData(data);
  writeCache(data);
  statusEl.hidden = true;

  // celebrate the winners
  const best = new Set();
  data.forEach((d, i) => { if (d && gradeInfo(d).grade === "good") best.add(i); });
  if (best.size > 0 && best.size <= 4) {
    best.forEach((i) => {
      const el = markers[i].getElement() && markers[i].getElement().querySelector(".pd-marker");
      if (el) { el.classList.add("good"); el.classList.add("pulse"); }
    });
  }
}

function applyData(data) {
  latestData = data;
  data.forEach((d, i) => {
    if (!d) return;
    const r = RESORTS[i];
    const grade = gradeInfo(d).grade;
    const el = markers[i].getElement() && markers[i].getElement().querySelector(".pd-marker");
    if (el) {
      el.classList.remove("none", "good", "okay", "poor");
      el.classList.add(grade);
      el.textContent = "🎿";
      el.setAttribute("aria-label", r.name + " — " + GRADE_LABEL[grade]);
    }
  });
  if (popup && popup.isOpen() && openIndex != null && data[openIndex]) {
    popup.options.maxHeight = popupMaxHeight();
    popup.setContent(makePopup(RESORTS[openIndex], data[openIndex]));
    capPopupHeight();
    popup.update();
    fitPopup();
  }
  renderBest(data);
}

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const { at, data } = JSON.parse(raw);
    if (Date.now() - at > 12 * 3600 * 1000) return null; // too stale
    if (!Array.isArray(data) || data.length !== RESORTS.length) return null;
    return data;
  } catch { return null; }
}

function writeCache(data) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data })); } catch {}
}

/* ---------- best in the next 3 days ---------- */

const bestListEl = document.getElementById("best-list");
const bestNoteEl = document.getElementById("best-note");

function renderBest(data) {
  bestListEl.innerHTML = "";
  const ranked = [];
  (data || []).forEach((d, i) => {
    if (!d) return;
    ranked.push({ d, i, info: gradeInfo(d) });
  });
  if (!ranked.length) {
    bestNoteEl.textContent = "Waiting for snow data…";
    return;
  }
  ranked.sort((a, b) => b.info.score - a.info.score);
  const top = ranked.slice(0, 5);

  bestNoteEl.textContent = "Ranked by new snow, base, warmth & wind";

  top.forEach((item, n) => {
    const r = RESORTS[item.i];
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "best-card " + item.info.grade;
    btn.setAttribute("aria-label",
      "Number " + (n + 1) + ": " + r.name + ", " + GRADE_LABEL[item.info.grade] +
      ", " + fmtSnow(item.d.snow3Cm) + " in the next three days. Show on map.");

    const rank = document.createElement("span");
    rank.className = "best-rank";
    rank.textContent = String(n + 1);
    rank.setAttribute("aria-hidden", "true");

    const name = document.createElement("span");
    name.className = "best-name";
    name.textContent = r.name;

    const region = document.createElement("span");
    region.className = "best-region";
    region.textContent = r.region;

    const snow = document.createElement("span");
    snow.className = "best-snow";
    const cm = Math.round(item.d.snow3Cm);
    snow.textContent = cm <= 0 ? "No new snow" : "+" + cm + " cm";

    const grade = document.createElement("span");
    grade.className = "best-grade";
    grade.textContent = GRADE_LABEL[item.info.grade];

    btn.append(rank, name, region, snow, grade);
    btn.addEventListener("click", () => focusResort(item.i));
    li.append(btn);
    bestListEl.append(li);
  });
}

/* ---------- resort search ---------- */

const searchEl = document.getElementById("search");
const resultsEl = document.getElementById("search-results");

function normalize(s) {
  return s.toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "");
}

function findMatches(query) {
  const q = normalize(query.trim());
  if (!q) return [];
  const starts = [];
  const contains = [];
  RESORTS.forEach((r, i) => {
    const name = normalize(r.name);
    const region = normalize(r.region);
    if (name.startsWith(q)) starts.push(i);
    else if (name.includes(q) || region.includes(q)) contains.push(i);
  });
  return starts.concat(contains);
}

function closeResults() {
  resultsEl.hidden = true;
  resultsEl.innerHTML = "";
  searchEl.setAttribute("aria-expanded", "false");
}

function showResults() {
  if (!searchEl.value.trim()) {
    closeResults();
    return;
  }
  const idxs = findMatches(searchEl.value);
  resultsEl.innerHTML = "";
  if (!idxs.length) {
    const li = document.createElement("li");
    li.className = "search-empty";
    li.textContent = "No resort matches that name.";
    resultsEl.append(li);
  } else {
    idxs.forEach((i) => {
      const r = RESORTS[i];
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      const btn = document.createElement("button");
      btn.type = "button";
      const nm = document.createElement("span");
      nm.className = "search-name";
      nm.textContent = r.name;
      const rg = document.createElement("span");
      rg.className = "search-region";
      rg.textContent = r.region;
      btn.append(nm, rg);
      btn.addEventListener("click", () => selectSearch(i));
      li.append(btn);
      resultsEl.append(li);
    });
  }
  resultsEl.hidden = false;
  searchEl.setAttribute("aria-expanded", "true");
}

function selectSearch(i) {
  searchEl.value = RESORTS[i].name;
  closeResults();
  searchEl.blur();
  focusResort(i);
}

searchEl.addEventListener("input", showResults);
searchEl.addEventListener("focus", () => { if (searchEl.value.trim()) showResults(); });
searchEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    const idxs = findMatches(searchEl.value);
    if (idxs.length) selectSearch(idxs[0]);
  } else if (e.key === "Escape") {
    closeResults();
  }
});
document.addEventListener("click", (e) => {
  if (!e.target.closest || !e.target.closest(".search")) closeResults();
});

let focusToken = 0;

function focusResort(i) {
  const r = RESORTS[i];
  const targetZoom = Math.max(map.getZoom(), 6);
  const token = ++focusToken;
  if (popup) popup.close();
  let opened = false;
  const open = () => {
    if (opened || token !== focusToken) return;
    opened = true;
    openResort(i);
  };
  map.once("moveend", open);
  map.flyTo([r.lat, r.lon], targetZoom, { duration: 1.1 });
  setTimeout(open, 1800); // safety net if the flight is interrupted before moveend
}

loadSnow();
// refresh if the page sits open for a while
setInterval(loadSnow, 30 * 60 * 1000);
