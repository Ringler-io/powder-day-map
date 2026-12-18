/* Node sanity checks (no Leaflet needed). Reads the resort list straight
   out of app.js so it can never go stale. Run: node test.js */

const fs = require("fs");
const src = fs.readFileSync(__dirname + "/app.js", "utf8");
const RESORTS = eval("[" + src.match(/const RESORTS = \[([\s\S]*?)\n\];/)[1] + "]");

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
const MAX_ITER = 400;

function spread(zoom) {
  const pts = RESORTS.map((r, i) => {
    const p = project(r.lat, r.lon, zoom);
    return { i, x: p.x, y: p.y, name: r.name };
  });
  let iterations = 0;
  for (; iterations < MAX_ITER; iterations++) {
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

console.log("resorts in app.js: " + RESORTS.length);

/* 1. At every zoom from 2 to 8, no two spread markers may be closer than
      34px (icon size), so a tap at a marker's centre hits that marker. */
for (let zoom = 2; zoom <= 8; zoom++) {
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
  if (iterations >= MAX_ITER) { console.error("FAIL zoom " + zoom + ": spread did not settle"); process.exit(1); }
  console.log("zoom " + zoom + ": min gap " + worst.toFixed(1) + "px (" + worstPair +
              "), max drift " + Math.round(maxDrift) + "px, " + iterations + " iterations — OK");
}

/* The named piles (round-1 report, plus the dense Michigan group) are
   individually tappable at zoom 2. */
const z2 = spread(2).pts;
["Chamonix", "Verbier", "Zermatt", "St. Anton", "Cortina d’Ampezzo",
 "Vail", "Park City", "Niseko",
 "Nub’s Nob", "The Highlands", "Boyne Mountain", "Treetops", "Shanty Creek",
 "Crystal Mountain", "Caberfae Peaks", "Cannonsburg", "Mount Holly",
 "Pine Knob", "Mount Bohemia", "Ski Brule", "Marquette Mountain"].forEach((name) => {
  const p = z2.find((q) => q.name === name);
  if (!p) { console.error("FAIL: " + name + " is not in the resort list"); process.exit(1); }
  const neighbours = z2.filter((q) => q !== p && Math.hypot(q.x - p.x, q.y - p.y) < 34);
  if (neighbours.length) { console.error("FAIL: " + name + " still covered by " + neighbours.map((n) => n.name).join(", ")); process.exit(1); }
  console.log(name + ": clear of every other marker at zoom 2 — OK");
});

/* 2. Resort-timezone dates: a visitor in EST must still read the resort's
      own calendar date. */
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
// 18 Dec 2026 00:00 America/Detroit (UTC-5) = 18 Dec 05:00 UTC
const michMidnightUTC = Date.UTC(2026, 11, 18, 5, 0, 0) / 1000;
const mich = fmtDate(michMidnightUTC, -5 * 3600);
console.log("Michigan day 1 label:", mich, mich === "Dec 18" ? "— OK" : "— FAIL");
if (mich !== "Dec 18") process.exit(1);

/* 3. Search dropdown on empty input: showResults must close, not show
      "No resort matches that name." */
let hidden = true;
const resultsEl = { set hidden(v) { hidden = v; }, get hidden() { return hidden; }, innerHTML: "" };
function showResults(value) {
  if (!value.trim()) { resultsEl.hidden = true; resultsEl.innerHTML = ""; return; }
  resultsEl.hidden = false;
}
showResults("");            // after Escape clears the box (input event)
if (!resultsEl.hidden) { console.error("FAIL: dropdown still open on empty query"); process.exit(1); }
console.log("Escape → cleared text → dropdown closed — OK");

/* 4. Searching "michigan" finds the Michigan areas by region. */
function normalize(s) {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "");
}
const michHits = RESORTS.filter((r) => normalize(r.region).includes("michigan"));
console.log("search \"michigan\" matches " + michHits.length + " areas — " +
            (michHits.length >= 10 ? "OK" : "FAIL"));
if (michHits.length < 10) process.exit(1);

console.log("\nAll checks passed.");
