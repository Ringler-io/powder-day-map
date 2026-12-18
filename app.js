/* Powder Day Map — live snow depth + 3-day snowfall via Open-Meteo */

"use strict";

/* name, region, lat, lon */
const RESORTS = [
  // North America
  { name: "Whistler Blackcomb", region: "Canada · BC",       lat: 50.116,  lon: -122.957 },
  { name: "Lake Louise",        region: "Canada · Alberta",  lat: 51.425,  lon: -116.135 },
  { name: "Vail",               region: "USA · Colorado",    lat: 39.631,  lon: -106.372 },
  { name: "Aspen Snowmass",     region: "USA · Colorado",    lat: 39.209,  lon: -106.949 },
  { name: "Park City",          region: "USA · Utah",        lat: 40.646,  lon: -111.508 },
  { name: "Jackson Hole",       region: "USA · Wyoming",     lat: 43.601,  lon: -110.737 },
  { name: "Mammoth Mountain",   region: "USA · California",  lat: 37.651,  lon: -119.021 },
  { name: "Stowe",              region: "USA · Vermont",     lat: 44.534,  lon: -72.787 },
  // Alps
  { name: "Chamonix",           region: "France",            lat: 45.924,  lon: 6.873 },
  { name: "Val Thorens",        region: "France",            lat: 45.298,  lon: 6.581 },
  { name: "Verbier",            region: "Switzerland",       lat: 46.096,  lon: 7.317 },
  { name: "Zermatt",            region: "Switzerland",       lat: 46.021,  lon: 7.749 },
  { name: "St. Anton",          region: "Austria",           lat: 47.129,  lon: 10.264 },
  { name: "Cortina d’Ampezzo",  region: "Italy",             lat: 46.540,  lon: 12.136 },
  // Nordics
  { name: "Hemsedal",           region: "Norway",            lat: 60.863,  lon: 8.183 },
  { name: "Åre",                region: "Sweden",            lat: 63.398,  lon: 13.102 },
  // Japan
  { name: "Niseko",             region: "Japan · Hokkaido",  lat: 42.805,  lon: 140.686 },
  { name: "Rusutsu",            region: "Japan · Hokkaido",  lat: 42.604,  lon: 140.993 },
  { name: "Hakuba",             region: "Japan · Honshu",    lat: 36.698,  lon: 137.793 },
  // Rest of the world
  { name: "Gulmarg",            region: "India · Kashmir",   lat: 34.048,  lon: 74.380 },
  { name: "Treble Cone",        region: "New Zealand",       lat: -44.600, lon: 169.145 },
  { name: "The Remarkables",    region: "New Zealand",       lat: -44.983, lon: 168.822 },
  { name: "Bariloche",          region: "Argentina",         lat: -41.157, lon: -71.528 },
  { name: "Las Leñas",          region: "Argentina",         lat: -35.139, lon: -70.290 },
  { name: "Valle Nevado",       region: "Chile",             lat: -33.348, lon: -70.245 },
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

function gradeFor(depthCm, snow3Cm) {
  if (depthCm == null || snow3Cm == null) return "none";
  if (snow3Cm >= 25 || (depthCm >= 60 && snow3Cm >= 10)) return "good";
  if (snow3Cm < 5 && depthCm < 20) return "poor";
  return "okay";
}

/* ---------- markers ---------- */

const markers = RESORTS.map((r) => {
  const icon = L.divIcon({
    className: "",
    html: '<div class="pd-marker none" role="img" aria-label="' + r.name + '">🎿</div>',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -14],
  });
  const m = L.marker([r.lat, r.lon], { icon, riseOnHover: true }).addTo(map);
  m.bindTooltip(r.name, { direction: "top", offset: [0, -18], className: "pd-tip" });
  m.bindPopup(makePopup(r, null), { className: "pd-popup", maxWidth: 300 });
  return m;
});

function makePopup(r, data) {
  const wrap = document.createElement("div");

  const h = document.createElement("h2");
  h.textContent = r.name;
  const reg = document.createElement("p");
  reg.className = "pd-region";
  reg.textContent = r.region;

  wrap.append(h, reg);

  let grade = "none";
  if (data) {
    grade = gradeFor(data.depthCm, data.snow3Cm);
    const g = document.createElement("span");
    g.className = "pd-grade " + grade;
    g.textContent = GRADE_LABEL[grade];
    wrap.append(g);

    const cm = (v) => (v == null ? "–" : Math.round(v) + " cm");
    const deg = (v) => (v == null ? "–" : Math.round(v) + "°C");
    const rows = document.createElement("table");
    rows.className = "pd-rows";
    rows.innerHTML =
      "<tr><td>Snow depth</td><td>" + cm(data.depthCm) + "</td></tr>" +
      "<tr><td>3-day snowfall</td><td>" + cm(data.snow3Cm) + "</td></tr>" +
      "<tr><td>Max today</td><td>" + deg(data.tMax) + "</td></tr>";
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

const CACHE_KEY = "powder-day-map-v1";

function buildUrl() {
  const lats = RESORTS.map((r) => r.lat).join(",");
  const lons = RESORTS.map((r) => r.lon).join(",");
  return (
    "https://api.open-meteo.com/v1/forecast" +
    "?latitude=" + lats + "&longitude=" + lons +
    "&hourly=snow_depth" +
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

  const fmtDate = (unixSec) => {
    const d = new Date(unixSec * 1000);
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };

  return {
    depthCm,
    snow3Cm,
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
  data.forEach((d, i) => { if (d && gradeFor(d.depthCm, d.snow3Cm) === "good") best.add(i); });
  if (best.size > 0 && best.size <= 4) {
    best.forEach((i) => {
      const el = markers[i].getElement() && markers[i].getElement().querySelector(".pd-marker");
      if (el) { el.classList.add("good"); el.classList.add("pulse"); }
    });
  }
}

function applyData(data) {
  data.forEach((d, i) => {
    if (!d) return;
    const r = RESORTS[i];
    const grade = gradeFor(d.depthCm, d.snow3Cm);
    const el = markers[i].getElement() && markers[i].getElement().querySelector(".pd-marker");
    if (el) {
      el.classList.remove("none", "good", "okay", "poor");
      el.classList.add(grade);
      el.textContent = "🎿";
      el.setAttribute("aria-label", r.name + " — " + GRADE_LABEL[grade]);
    }
    markers[i].setPopupContent(makePopup(r, d));
  });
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

loadSnow();
// refresh if the page sits open for a while
setInterval(loadSnow, 30 * 60 * 1000);
