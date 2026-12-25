// Deutschland und Schweiz: Ortspunkte aus OpenStreetMap, Größenordnung aus GeoNames.
import { createRequire } from 'node:module';
import { inPolygons } from './lib.mjs';
import { norm } from './places-at.mjs';
import { tilesFor, fetchTiles, features } from './tiles.mjs';

const require = createRequire(import.meta.url);
const short = (s) => norm(s.replace(/\(.*?\)|\/.*$/g, '')).replace(/ (bei|an der|am|im|in|ob|auf|unter|vor|zu|a d) .*/, '').trim();
const km = (a, b) => Math.hypot((a[0] - b[0]) * 111.3 * Math.cos((a[1] * Math.PI) / 180), (a[1] - b[1]) * 111.3);

export function placeTiles(list, seen, out) {
  for (const t of list) for (const f of features(t, 'place')) {
    if (!['city', 'town', 'village', 'hamlet', 'suburb', 'isolated_dwelling'].includes(f.p.class)) continue;
    const ll = f.g[0][0], k = f.p.name + ll.map((v) => v.toFixed(2)); if (seen.has(k) || !f.p.name) continue;
    seen.add(k); out.push({ n: f.p.name.split(' - ')[0], de: f.p['name:de']?.split(' - ')[0], c: f.p.class, ll });
  }
  return out;
}

export function loadGeoPlaces(cfg, b, { districtAt, zooms }) {
  const seen = new Set(), osm = [], country = b.countryPolys;
  for (const z of zooms) { const l = tilesFor(cfg.bbox, z); fetchTiles(l); placeTiles(l, seen, osm); }
  const inland = osm.filter((p) => inPolygons(b.fwd(p.ll), country));
  const grid = new Map(), cell = (ll) => `${Math.floor(ll[0] * 8)},${Math.floor(ll[1] * 10)}`;
  for (const p of inland) { const k = cell(p.ll); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); }
  const around = (ll) => { const o = [], a = Math.floor(ll[0] * 8), c = Math.floor(ll[1] * 10); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) o.push(...(grid.get(`${a + i},${c + j}`) || [])); return o; };
  const rows = [], used = new Map();
  const cities = require('all-the-cities').filter((c) => c.country === cfg.id.toUpperCase() && !['PPLX', 'PPLL', 'PPLH', 'PPLS', 'PPLG', 'PPLQ', 'PPLW'].includes(c.featureCode)).sort((x, y) => y.population - x.population);
  for (const g of cities) {
    const ll = g.loc.coordinates, name = cfg.geoAlias?.[g.name] || g.name, nm = norm(name), sh = short(name), near = around(ll).filter((p) => km(p.ll, ll) < 7);
    const hit = near.filter((p) => [p.n, p.de].some((x) => x && (norm(x) === nm || x.split('/').some((y) => norm(y) === nm))))[0] || near.filter((p) => [p.n, p.de].some((x) => x && short(x) === sh)).sort((x, y) => km(x.ll, ll) - km(y.ll, ll))[0];
    const seat = /^PPL(C|A\d?)$/.test(g.featureCode);
    if (!hit && (!seat || g.population > 30000)) continue; // große Orte ohne Treffer sind meist Stadtteile
    if (hit && !seat && !['city', 'town'].includes(hit.c) && g.population > 9000) continue;
    const key = hit ? hit.n + hit.ll : name + ll;
    if (used.has(key)) continue;
    const r = { n: hit ? hit.n : name, de: hit?.de, ll: hit ? hit.ll : ll, pop: g.population, c: hit?.c || 'village', osm: !!hit, seat };
    used.set(key, r); rows.push(r);
  }
  for (const p of inland) if (['city', 'town'].includes(p.c) && !used.has(p.n + p.ll)) rows.push({ n: p.n, de: p.de, ll: p.ll, pop: 0, c: p.c, osm: true });
  for (const r of rows) { r.u = b.fwd(r.ll); r.d = districtAt(r.ll); }
  return rows.filter((r) => r.d);
}

// Einzelne kleine Orte an ihrer ungefähren Lage nachschlagen
export function findSmall(list, b) {
  const out = [], miss = [];
  for (const [n, lo, la, label] of list) {
    const t = tilesFor([lo - 0.05, la - 0.035, lo + 0.05, la + 0.035], 12); fetchTiles(t);
    const c = placeTiles(t, new Set(), []).filter((p) => p.n === n || p.de === n).sort((x, y) => km(x.ll, [lo, la]) - km(y.ll, [lo, la]))[0];
    if (!c || km(c.ll, [lo, la]) > 12) { miss.push(n); continue; }
    out.push({ n: label || n, ll: c.ll, u: b.fwd(c.ll), c: c.c, off: km(c.ll, [lo, la]) });
  }
  return { out, miss };
}

// In welchem Bezirk liegt ein Punkt? Rechnet mit den genauen Grenzen; knapp daneben (Ufer) zählt der nächste
export function locator(list) {
  const all = list.map(({ d, s, g }) => { const p = g.type === 'Polygon' ? [g.coordinates] : g.coordinates; let w = 180, so = 90, e = -180, n = -90; for (const q of p) for (const c of q[0]) { w = Math.min(w, c[0]); e = Math.max(e, c[0]); so = Math.min(so, c[1]); n = Math.max(n, c[1]); } return { d, s, p, box: [w, so, e, n] }; });
  const inBox = ([x, y], b, m = 0) => x >= b[0] - m && x <= b[2] + m && y >= b[1] - m && y <= b[3] + m;
  return (ll) => {
    const hit = all.find((k) => inBox(ll, k.box) && inPolygons(ll, k.p));
    if (hit) return hit;
    let best = null, m = 0.03;
    for (const k of all) if (inBox(ll, k.box, 0.03)) for (const q of k.p) for (const c of q[0]) { const d = Math.hypot((c[0] - ll[0]) * 0.67, c[1] - ll[1]); if (d < m) { m = d; best = k; } }
    return best;
  };
}
