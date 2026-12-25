// OpenMapTiles-Kacheln (OpenFreeMap, Daten: OpenStreetMap) laden und lesen.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as PBF from 'pbf';
import { VectorTile } from '@mapbox/vector-tile';

const Reader = PBF.PbfReader || PBF.default;
export const VERSION = process.env.OFM_VERSION || '20261220_080001_pt';
export const DIR = process.env.TILE_DIR || new URL('./kacheln', import.meta.url).pathname;

export const lon2x = (l, z) => ((l + 180) / 360) * 2 ** z;
export const lat2y = (l, z) => { const r = (l * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z; };
export const x2lon = (x, z) => (x / 2 ** z) * 360 - 180;
export const y2lat = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;

export function tilesFor([w, s, e, n], z) {
  const o = [];
  for (let x = Math.floor(lon2x(w, z)); x <= Math.floor(lon2x(e, z)); x++)
    for (let y = Math.floor(lat2y(n, z)); y <= Math.floor(lat2y(s, z)); y++) o.push([z, x, y]);
  return o;
}

export function fetchTiles(list) {
  fs.mkdirSync(DIR, { recursive: true });
  const todo = list.filter(([z, x, y]) => !fs.existsSync(`${DIR}/${z}_${x}_${y}.pbf`));
  if (!todo.length) return 0;
  const cfg = `${DIR}/curl.${process.pid}.cfg`;
  fs.writeFileSync(cfg, todo.map(([z, x, y]) => `url = "https://tiles.openfreemap.org/planet/${VERSION}/${z}/${x}/${y}.pbf"\noutput = "${DIR}/${z}_${x}_${y}.pbf"`).join('\n'));
  try { execFileSync('curl', ['-sS', '--compressed', '--fail', '--retry', '3', '-Z', '--parallel-max', '12', '-K', cfg], { stdio: ['ignore', 'ignore', 'pipe'] }); } catch (e) { console.error(String(e.stderr).slice(0, 300)); }
  fs.unlinkSync(cfg);
  return todo.length;
}

// Liefert Features einer Ebene mit Geometrie in Länge/Breite. clip schneidet am Kachelrand ab,
// damit sich benachbarte Kacheln nicht überlappen.
export function* features([z, x, y], layer, { clip = false } = {}) {
  const f = `${DIR}/${z}_${x}_${y}.pbf`;
  if (!fs.existsSync(f)) return;
  const buf = fs.readFileSync(f);
  if (!buf.length) return;
  const l = new VectorTile(new Reader(buf)).layers[layer];
  if (!l) return;
  const E = l.extent;
  const ll = (p) => [x2lon(x + p[0] / E, z), y2lat(y + p[1] / E, z)];
  for (let i = 0; i < l.length; i++) {
    const ft = l.feature(i);
    let g = ft.loadGeometry().map((r) => r.map((p) => [p.x, p.y]));
    if (clip && ft.type === 2) g = g.flatMap((r) => clipLine(r, E));
    if (clip && ft.type === 3) g = g.map((r) => clipRing(r, E)).filter((r) => r.length > 3);
    if (g.length) yield { p: ft.properties, type: ft.type, g: g.map((r) => r.map(ll)) };
  }
}

function clipLine(line, E) {
  const out = []; let cur = [];
  const ins = (p) => p[0] >= 0 && p[0] <= E && p[1] >= 0 && p[1] <= E;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1]; let ok = true;
    for (const [p, q] of [[-dx, a[0]], [dx, E - a[0]], [-dy, a[1]], [dy, E - a[1]]]) {
      if (p === 0) { if (q < 0) ok = false; } else { const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); }
    }
    if (!ok || t0 > t1) { if (cur.length > 1) out.push(cur); cur = []; continue; }
    const A = [a[0] + t0 * dx, a[1] + t0 * dy], B = [a[0] + t1 * dx, a[1] + t1 * dy];
    if (!cur.length) cur.push(A);
    cur.push(B);
    if (!ins(b)) { if (cur.length > 1) out.push(cur); cur = []; }
  }
  if (cur.length > 1) out.push(cur);
  return out;
}

function clipRing(ring, E) {
  let r = ring;
  const edges = [[(p) => p[0] >= 0, (a, b) => cut(a, b, 0, 0)], [(p) => p[0] <= E, (a, b) => cut(a, b, 0, E)], [(p) => p[1] >= 0, (a, b) => cut(a, b, 1, 0)], [(p) => p[1] <= E, (a, b) => cut(a, b, 1, E)]];
  for (const [inside, inter] of edges) {
    const o = [];
    for (let i = 0; i < r.length; i++) {
      const a = r[(i + r.length - 1) % r.length], b = r[i];
      if (inside(b)) { if (!inside(a)) o.push(inter(a, b)); o.push(b); } else if (inside(a)) o.push(inter(a, b));
    }
    r = o;
  }
  if (r.length) r.push(r[0]);
  return r;
}
function cut(a, b, k, v) { const t = (v - a[k]) / (b[k] - a[k]); const p = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; p[k] = v; return p; }
