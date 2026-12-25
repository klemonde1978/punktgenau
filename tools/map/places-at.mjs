// Österreich: Gemeinden (Statistik Austria) mit Ortsmittelpunkten (OpenStreetMap) verbinden.
import fs from 'node:fs';
import { readJson, inRing } from './lib.mjs';
import { tilesFor, fetchTiles, features } from './tiles.mjs';

const SRC = process.env.MAP_SRC || new URL('./quellen', import.meta.url).pathname;

export const norm = (s) => s.toLowerCase().replace(/\bst\.\s*/g, 'sankt ').replace(/ß/g, 'ss').replace(/a\.\s?d\.\s?/g, 'an der ').replace(/\bi\.\s*/g, 'im ').replace(/\ba\.\s*/g, 'am ').replace(/[-–/]/g, ' ').replace(/\s+/g, ' ').trim();
export const base = (s) => norm(s).replace(/ (bei|an der|am|im|in|ob|auf|unter|vor|zu) .*/, '');
const polysOf = (f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates);
const inside = (p, f) => polysOf(f).some((q) => inRing(p, q[0]) && !q.slice(1).some((h) => inRing(p, h)));

export function loadAdmin() {
  const all = readJson(`${SRC}/austria/2021/simplified-95/gemeinden_95_geo.json`).features;
  const gem = all.filter((f) => !(f.properties.iso[0] === '9' && f.properties.iso !== '90001'));
  const popD = {}, popG = {}, nameD = {}, popS = {}, byName = {};
  const NUTS = { AT11: 1, AT21: 2, AT12: 3, AT31: 4, AT32: 5, AT22: 6, AT33: 7, AT34: 8, AT13: 9 };
  for (const l of fs.readFileSync(`${SRC}/bev.csv`, 'utf8').split(/\r?\n/)) {
    const c = l.split(';'), v = +c.at(-1);
    if (/^\d{5}$/.test(c[0])) { popG[c[0]] = v; byName[c[1]] = v; }
    else if (/^\d{3}$/.test(c[0])) { popD[c[0]] = v; nameD[c[0]] = c[1]; }
    else if (NUTS[c[0]]) popS[NUTS[c[0]]] = v;
  }
  const topD = Object.fromEntries(readJson(`${SRC}/austria/2021/simplified-99.5/bezirke_995_geo.json`).features.map((f) => [f.properties.iso, f.properties.name]));
  const clean = (n) => n.replace(/\s*\(Stadt\)/, ' (Stadt)').replace(/\s*\(Land\)/, '-Land').replace(/^(\S+) Land$/, '$1-Land').replace(/^(\S+) Stadt$/, '$1 (Stadt)').replace(/^Stadt (.+)$/, '$1 (Stadt)').replace(/^Innsbruck-Stadt$/, 'Innsbruck (Stadt)').replace(/^Sankt /, 'St. ');
  const districts = {};
  for (const [k, n] of Object.entries(topD)) if (k[0] !== '9' || k === '900') {
    const name = clean(n === 'Wien(Stadt)' ? 'Wien' : n);
    const city = /\(Stadt\)/.test(name) || k === '900' || k === '102';
    districts[k] = { name, pop: popD[k] || (k === '900' ? popS[9] : undefined), city };
  }
  const feats = gem.map((f) => ({ type: 'Feature', geometry: f.geometry, properties: { d: f.properties.iso === '90001' ? '900' : f.properties.iso.slice(0, 3), s: f.properties.iso[0] } }));
  return { feats, gem, popG, byName, districts, popS };
}

export function loadPlaces(cfg, admin) {
  // Ortspunkte aus Zoom 10, 11 und (für Lücken) 12
  const osm = []; const seen = new Set();
  const take = (list) => { for (const t of list) for (const f of features(t, 'place')) {
    if (!['city', 'town', 'village', 'hamlet', 'suburb', 'quarter', 'neighbourhood', 'isolated_dwelling'].includes(f.p.class)) continue;
    const [lo, la] = f.g[0][0]; const k = f.p.name + lo.toFixed(2) + la.toFixed(2); if (seen.has(k)) continue; seen.add(k); osm.push({ n: f.p.name, de: f.p['name:de'], c: f.p.class, ll: [lo, la] });
  } };
  for (const z of [10, 11]) { const l = tilesFor(cfg.bbox, z); fetchTiles(l); take(l); }
  const names = (p) => [p.n, p.de].filter(Boolean).flatMap((x) => [x, ...x.split('/')]).map(norm);
  const match = (f, wantName) => {
    let w = 1e9, s = 1e9, e = -1e9, n = -1e9; for (const q of polysOf(f)) for (const c of q[0]) { w = Math.min(w, c[0]); s = Math.min(s, c[1]); e = Math.max(e, c[0]); n = Math.max(n, c[1]); }
    const m = 0.02, cand = osm.filter((p) => p.ll[0] > w - m && p.ll[0] < e + m && p.ll[1] > s - m && p.ll[1] < n + m), ins = cand.filter((p) => inside(p.ll, f));
    const nm = norm(wantName), bs = base(wantName); const order = ['city', 'town', 'village', 'suburb', 'hamlet', 'quarter', 'neighbourhood', 'isolated_dwelling'];
    const pick = (l) => l.sort((a, b) => order.indexOf(a.c) - order.indexOf(b.c))[0];
    return { hit: pick(ins.filter((p) => names(p).includes(nm))) || pick(cand.filter((p) => names(p).includes(nm))) || pick(ins.filter((p) => names(p).some((x) => base(x) === bs))), box: [w, s, e, n] };
  };
  const rows = [], missing = [];
  for (const f of admin.gem) rows.push({ f, off: f.properties.name, iso: f.properties.iso });
  for (const r of rows) { const rn = cfg.rename[r.off]; const m = match(r.f, rn ? rn[1] : r.off); r.hit = m.hit; r.box = m.box; if (!m.hit) missing.push(r); }
  const extra = new Map(); for (const r of missing) for (const t of tilesFor(r.box, 12)) extra.set(t.join(), t);
  fetchTiles([...extra.values()]); take([...extra.values()]);
  for (const r of missing) { const rn = cfg.rename[r.off]; r.hit = match(r.f, rn ? rn[1] : r.off).hit; }
  return { rows, osm };
}
