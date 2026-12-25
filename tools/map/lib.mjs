// Gemeinsame Hilfen für die Kartenaufbereitung.
import fs from 'node:fs';
import zlib from 'node:zlib';
import proj4 from 'proj4';
import mapshaper from 'mapshaper';

export const UNIT_M = 50; // eine Karteneinheit = 50 m
const WGS = '+proj=longlat +datum=WGS84 +no_defs';

export function makeProjection(def) {
  const p = proj4(WGS, def);
  return ([lon, lat]) => p.forward([lon, lat]);
}

export const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

export async function mapshaperRun(cmd, input) {
  return mapshaper.applyCommands(cmd, input);
}

// Punkt in Ring / Polygon (Ringe als [[x,y],...]; erster Ring außen).
export function inRing(p, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
export const inPolygons = (p, polys) => polys.some((rings) => inRing(p, rings[0]) && !rings.slice(1).some((h) => inRing(p, h)));

export function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
export function lineDist(p, line) {
  let m = Infinity;
  for (let i = 1; i < line.length; i++) m = Math.min(m, segDist(p, line[i - 1], line[i]));
  return m;
}

export function simplify(line, tol) { // Douglas-Peucker
  if (line.length < 3) return line;
  const keep = new Uint8Array(line.length); keep[0] = keep[line.length - 1] = 1;
  const st = [[0, line.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let m = 0, k = -1;
    for (let i = a + 1; i < b; i++) { const d = segDist(line[i], line[a], line[b]); if (d > m) { m = d; k = i; } }
    if (m > tol) { keep[k] = 1; st.push([a, k], [k, b]); }
  }
  return line.filter((_, i) => keep[i]);
}

// Ganzzahlige Differenzen: [x0,y0,dx1,dy1,...]
export function delta(line) {
  const o = []; let px = 0, py = 0, first = true;
  for (const [x, y] of line) {
    const X = Math.round(x), Y = Math.round(y);
    if (!first && X === px && Y === py) continue;
    o.push(X - px, Y - py); px = X; py = Y; first = false;
  }
  return o;
}

// Linienstücke (auch über Kachelgrenzen, mit Überlappung) zu langen Linien verbinden.
export function stitch(parts, tol) {
  const lines = parts.filter((l) => l.length > 1).map((l) => l.slice());
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let changed = true;
  while (changed) {
    changed = false;
    outer: for (let i = 0; i < lines.length; i++) {
      for (let j = 0; j < lines.length; j++) {
        if (i === j) continue;
        const A = lines[i], B = lines[j];
        const opts = [[A, B, d(A.at(-1), B[0])], [A, B.slice().reverse(), d(A.at(-1), B.at(-1))], [A.slice().reverse(), B, d(A[0], B[0])]];
        const best = opts.sort((x, y) => x[2] - y[2])[0];
        if (best[2] <= tol) { lines[i] = best[0].concat(best[1]); lines.splice(j, 1); changed = true; break outer; }
      }
    }
  }
  return lines;
}

export const gz = (buf) => zlib.gzipSync(buf, { level: 9 }).length;
