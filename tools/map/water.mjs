// Flüsse und Seen aus den Kacheln.
import { tilesFor, fetchTiles, features } from './tiles.mjs';
import { stitch, simplify, lineDist, inPolygons, inRing, mapshaperRun, delta } from './lib.mjs';

const nameOf = (p) => [p.name, p['name:de'], p['name:latin']].filter(Boolean);

// wanted: Map Name -> {names:[...], ...}; Ergebnis: Name -> Linien in Karteneinheiten
export function rivers({ bbox, zoom, fwd, wanted, countryPolys, buffer = 30, tol = 2.2, minLen = 40 }) {
  const list = tilesFor(bbox, zoom); fetchTiles(list);
  const alias = new Map(); for (const [k, v] of Object.entries(wanted)) for (const n of [k, ...(v.also || [])]) alias.set(n, [...(alias.get(n) || []), k]);
  const parts = {};
  for (const t of list) for (const f of features(t, 'waterway', { clip: true })) {
    if (f.p.class !== 'river' && f.p.class !== 'canal' && f.p.class !== 'stream') continue;
    const keys = new Set(nameOf(f.p).flatMap((n) => alias.get(n) || []));
    for (const k of keys) {
      const box = wanted[k].box; // [w,s,e,n] grenzt gleichnamige Flüsse ab
      for (const l of f.g) { if (box && !l.some(([x, y]) => x > box[0] && x < box[2] && y > box[1] && y < box[3])) continue; (parts[k] ??= []).push(l.map(fwd)); }
    }
  }
  const outer = countryPolys.map((p) => p[0]);
  const near = (p) => inPolygons(p, countryPolys) || outer.some((r) => lineDist(p, r) < buffer);
  const out = {};
  for (const [k, ls] of Object.entries(parts)) {
    const joined = stitch(ls, 4).map((l) => simplify(l, tol));
    const kept = [];
    for (const l of joined) { // auf das Land beschneiden
      let cur = [];
      for (let i = 0; i < l.length; i++) { if (near(l[i])) cur.push(l[i]); else { if (cur.length) { cur.push(l[i]); kept.push(cur); } cur = []; } }
      if (cur.length > 1) kept.push(cur);
    }
    const len = (l) => l.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0);
    const good = kept.filter((l) => l.length > 1 && len(l) >= minLen);
    if (good.length) out[k] = { lines: good, km: good.reduce((s, l) => s + len(l), 0) * 0.05 };
  }
  return out;
}

// Seen: alle Wasserflächen verschmelzen und über einen Punkt im See dem Namen zuordnen.
export async function lakes({ bbox, zoom, fwd, wanted, countryPolys, tol = 1.6 }) {
  const list = tilesFor(bbox, zoom); fetchTiles(list);
  const feats = [];
  for (const t of list) for (const f of features(t, 'water', { clip: true })) {
    if (f.p.class === 'river' || f.p.class === 'ocean' || f.p.class === 'swimming_pool' || f.p.class === 'dock') continue;
    const polys = []; // Ringe nach Umlaufsinn gruppieren
    for (const r of f.g) { const a = area(r); if (a < 0 || !polys.length) polys.push([r]); else polys.at(-1).push(r); }
    for (const p of polys) feats.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: p.map((r) => r.map(fwd)) } });
  }
  const out = await mapshaperRun('-i w.json -snap interval=1.5 -dissolve2 -explode -o o.json format=geojson precision=0.01', { 'w.json': JSON.stringify({ type: 'FeatureCollection', features: feats }) });
  const gj = JSON.parse(out['o.json'].toString());
  const polys = (gj.features || gj.geometries).map((g) => (g.geometry || g).coordinates);
  const res = {};
  for (const [name, w] of Object.entries(wanted)) {
    const hit = [];
    for (const pt of w.at) {
      const p = fwd(pt);
      let best = polys.find((r) => inRing(p, r[0]) && !r.slice(1).some((h) => inRing(p, h)));
      if (!best) { let m = 40; for (const r of polys) { if (r[0].length < 8) continue; const d = lineDist(p, r[0]); if (d < m) { m = d; best = r; } } }
      if (best && !hit.includes(best)) hit.push(best);
    }
    if (!hit.length) { console.warn('See nicht gefunden:', name); continue; }
    const s = hit.map((r) => r.filter((q, i) => i === 0 || Math.abs(area(q)) > 60).map((q) => simplify(q, tol)));
    res[name] = { polys: s, km2: s.reduce((a, r) => a + Math.abs(area(r[0])), 0) * 0.0025 };
  }
  return res;
}
export const area = (r) => { let a = 0; for (let i = 1; i < r.length; i++) a += r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1]; return a / 2; };
export const encLines = (ls) => ls.map(delta);
