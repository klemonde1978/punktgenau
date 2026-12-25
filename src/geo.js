// Kartendaten laden, entpacken und Abstände berechnen.
// Alle Koordinaten sind eben projiziert; eine Einheit ist `unit` Kilometer groß.

const cache = new Map();

export async function loadCountry(id, base = '') {
  if (!cache.has(id)) {
    cache.set(id, fetch(`${base}data/${id}.json`).then((r) => {
      if (!r.ok) throw new Error(`Karte ${id} nicht geladen (${r.status})`);
      return r.json();
    }).then(decode).catch((e) => { cache.delete(id); throw e; }));
  }
  return cache.get(id);
}

function undelta(a) {
  const o = []; let x = 0, y = 0;
  for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o.push([x, y]); }
  return o;
}

export function decode(raw) {
  const arcs = raw.arcs.map(undelta);
  const ring = (ids) => {
    const o = [];
    for (const i of ids) {
      const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i];
      for (let k = o.length ? 1 : 0; k < a.length; k++) o.push(a[k]);
    }
    return o;
  };
  const polys = (a) => a.map((p) => p.map(ring));
  const withBox = (o) => { o.box = boxOf(o.polys ? o.polys.map((p) => p[0]) : o.lines); return o; };
  const states = raw.states.map((s) => withBox({ ...s, polys: polys(s.a) }));
  const districts = raw.districts.map((d) => withBox({ ...d, polys: polys(d.a) }));
  const lakes = raw.lakes.map((l) => withBox({ ...l, polys: l.p.map((p) => p.map(undelta)) }));
  const rivers = raw.rivers.map((r) => withBox({ ...r, lines: r.l.map(undelta) }));
  const places = raw.places.map(([n, x, y, d, s, pop, lv, odd]) => ({ n, x, y, d, s, pop, lv, odd: !!odd }));
  return {
    id: raw.id, name: raw.name, in: raw.in, w: raw.w, h: raw.h, unit: raw.unit, decay: raw.decay, words: raw.words, census: !!raw.census,
    arcs, kind: raw.kind, outline: polys(raw.outline), states, districts, lakes, rivers, peaks: raw.peaks, places,
  };
}

function boxOf(lines) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of lines) for (const [x, y] of l) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
}

export function inRing(x, y, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

export function inPolys(x, y, polys) {
  return polys.some((p) => inRing(x, y, p[0]) && !p.slice(1).some((h) => inRing(x, y, h)));
}

// Nächster Punkt auf einem Linienzug: [Abstand, x, y]
export function nearestOnLines(x, y, lines) {
  let best = [Infinity, x, y];
  for (const l of lines) {
    for (let i = 1; i < l.length; i++) {
      const a = l[i - 1], b = l[i], dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy;
      const t = q ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / q)) : 0;
      const px = a[0] + t * dx, py = a[1] + t * dy, d = Math.hypot(x - px, y - py);
      if (d < best[0]) best = [d, px, py];
    }
  }
  return best;
}
