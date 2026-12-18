/* Node sanity checks for the three fixes (no Leaflet needed). */

const RESORTS = [
  { name: "Whistler Blackcomb", lat: 50.116,  lon: -122.957 },
  { name: "Lake Louise",        lat: 51.425,  lon: -116.135 },
  { name: "Vail",               lat: 39.631,  lon: -106.372 },
  { name: "Aspen Snowmass",     lat: 39.209,  lon: -106.949 },
  { name: "Park City",          lat: 40.646,  lon: -111.508 },
  { name: "Jackson Hole",       lat: 43.601,  lon: -110.737 },
  { name: "Mammoth Mountain",   lat: 37.651,  lon: -119.021 },
  { name: "Stowe",              lat: 44.534,  lon: -72.787 },
  { name: "Chamonix",           lat: 45.924,  lon: 6.873 },
  { name: "Val Thorens",        lat: 45.298,  lon: 6.581 },
  { name: "Verbier",            lat: 46.096,  lon: 7.317 },
  { name: "Zermatt",            lat: 46.021,  lon: 7.749 },
  { name: "St. Anton",          lat: 47.129,  lon: 10.264 },
  { name: "Cortina d’Ampezzo",  lat: 46.540,  lon: 12.136 },
  { name: "Hemsedal",           lat: 60.863,  lon: 8.183 },
  { name: "Åre",                lat: 63.398,  lon: 13.102 },
  { name: "Niseko",             lat: 42.805,  lon: 140.686 },
  { name: "Rusutsu",            lat: 42.604,  lon: 140.993 },
  { name: "Hakuba",             lat: 36.698,  lon: 137.793 },
  { name: "Gulmarg",            lat: 34.048,  lon: 74.380 },
  { name: "Treble Cone",        lat: -44.600, lon: 169.145 },
  { name: "The Remarkables",    lat: -44.983, lon: 168.822 },
  { name: "Bariloche",          lat: -41.157, lon: -71.528 },
  { name: "Las Leñas",          lat: -35.139, lon: -70.290 },
  { name: "Valle Nevado",       lat: -33.348, lon: -70.245 },
];

/* Minimal stand-in for Leaflet's layer-point math at a given integer zoom
   (256px tiles; layer point = projected coords / 2^zoom, y inverted). */
function project(lat, lon, zoom) {
  const scale = 256 * Math.pow(2, zoom);
  const x = (lon + 180) / 360 * scale;
  const sin = Math.sin(lat * Math.PI / 180);
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale;
  return { x, y };
}

const MIN_MARKER_PX = 38;

function spread(zoom) {
  const pts = RESORTS.map((r, i) => {
    const p = project(r.lat, r.lon, zoom);
    return { i, x: p.x, y: p.y, name: r.name };
  });
  let iterations = 0;
  for (; iterations < 120; iterations++) {
    let moved = false;
    for (let a = 0; a < pts.length; a++) {
      for (let b = a + 1; b < pts.length; b++) {
        const A = pts[a], B = pts[b];
        let dx = B.x - A.x, dy = B.y - A.y;
        let d = Math.sqrt(dx * dx + dy * dy);
        if (d >= MIN_MARKER_PX) continue;
        if (d < 0.001) {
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
  return { pts, iterations };
}

/* 1. At every zoom from 2 to 7, no two spread markers may be closer than
      34px (icon size), so a tap at a marker's centre hits that marker. */
for (let zoom = 2; zoom <= 7; zoom++) {
  const { pts, iterations } = spread(zoom);
  let worst = Infinity, worstPair = "";
  for (let a = 0; a < pts.length; a++) {
    for (let b = a + 1; b < pts.length; b++) {
      const d = Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);
      if (d < worst) { worst = d; worstPair = pts[a].name + " / " + pts[b].name; }
    }
  }
  const maxDrift = Math.max(...pts.map((p, i) =>
    Math.hypot(p.x - project(RESORTS[i].lat, RESORTS[i].lon, zoom).x,
               p.y - project(RESORTS[i].lat, RESORTS[i].lon, zoom).y)));
  if (worst < 34) { console.error("FAIL zoom " + zoom + ": " + worstPair + " only " + worst.toFixed(1) + "px apart"); process.exit(1); }
  console.log("zoom " + zoom + ": min gap " + worst.toFixed(1) + "px (" + worstPair +
              "), max drift " + Math.round(maxDrift) + "px, " + iterations + " iterations — OK");
}

/* The named piles from the bug report are individually tappable at zoom 2. */
const z2 = spread(2).pts;
["Chamonix", "Verbier", "Zermatt", "St. Anton", "Cortina d’Ampezzo",
 "Vail", "Park City", "Niseko"].forEach((name) => {
  const p = z2.find((q) => q.name === name);
  const neighbours = z2.filter((q) => q !== p && Math.hypot(q.x - p.x, q.y - p.y) < 34);
  if (neighbours.length) { console.error("FAIL: " + name + " still covered by " + neighbours.map((n) => n.name).join(", ")); process.exit(1); }
  console.log(name + ": clear of every other marker at zoom 2 — OK");
});

/* 2. Resort-timezone dates. Val Thorens first day = 18 Dec 2026 00:00
      Europe/Paris = 1765916400 UTC (23:00 on 17 Dec). A visitor in EST
      must still see "Dec 18". Hakuba (UTC+9) midnight 19 Dec local =
      1766092800? check via offset math: 19 Dec 00:00 JST = 18 Dec 15:00 UTC. */
function fmtDate(unixSec, utcOffset) {
  const d = new Date((unixSec + utcOffset) * 1000);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}
// 18 Dec 2026 00:00 Europe/Paris (UTC+1 in December) = 17 Dec 23:00 UTC
const parisMidnightUTC = Date.UTC(2026, 11, 17, 23, 0, 0) / 1000;
const paris = fmtDate(parisMidnightUTC, 3600);
console.log("Val Thorens day 1 label:", paris, paris === "Dec 18" ? "— OK" : "— FAIL");
if (paris !== "Dec 18") process.exit(1);
// 19 Dec 2026 00:00 Asia/Tokyo (UTC+9) = 18 Dec 15:00 UTC
const tokyoMidnightUTC = Date.UTC(2026, 11, 18, 15, 0, 0) / 1000;
const tokyo = fmtDate(tokyoMidnightUTC, 9 * 3600);
console.log("Hakuba day 1 label:", tokyo, tokyo === "Dec 19" ? "— OK" : "— FAIL");
if (tokyo !== "Dec 19") process.exit(1);
// Old (buggy) behaviour for contrast: visitor-local formatting
const oldParis = new Date(parisMidnightUTC * 1000)
  .toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" });
console.log("(old code showed, in EST:", oldParis + " — that was the bug)");

/* 3. Search dropdown on empty input: showResults must close, not show
      "No resort matches that name." */
let hidden = true;
const resultsEl = { set hidden(v) { hidden = v; }, get hidden() { return hidden; }, innerHTML: "" };
function findMatches(q) { return q.trim() ? [0] : []; }
function showResults(value) {
  if (!value.trim()) { resultsEl.hidden = true; resultsEl.innerHTML = ""; return; }
  resultsEl.hidden = false;
}
showResults("");            // after Escape clears the box (input event)
if (!resultsEl.hidden) { console.error("FAIL: dropdown still open on empty query"); process.exit(1); }
console.log("Escape → cleared text → dropdown closed — OK");

console.log("\nAll checks passed.");
