// Gemeinsamer Abschluss: Flüsse, Seen, Gipfel, Orte in das kompakte Spielformat bringen.
import { rings } from './borders.mjs';
import { inPolygons, lineDist } from './lib.mjs';
import { tilesFor, fetchTiles, features } from './tiles.mjs';
import { rivers, lakes, encLines } from './water.mjs';

const R = (v) => Math.round(v);

export async function finish(cfg, b, { places, districts, popS }) {
  const sKeys = b.states.map((s) => s.p.s).sort((a, c) => (cfg.states[a][0] > cfg.states[c][0] ? 1 : -1));
  const dKeys = b.districts.map((d) => d.p.d);
  const sIdx = Object.fromEntries(sKeys.map((k, i) => [k, i])), dIdx = Object.fromEntries(dKeys.map((k, i) => [k, i]));
  const sOf = Object.fromEntries(b.states.map((s) => [s.p.s, s])), dOf = Object.fromEntries(b.districts.map((d) => [d.p.d, d]));
  const cPoly = rings(b.country[0].a, b.arcs);
  const sPoly = sKeys.map((k) => rings(sOf[k].a, b.arcs));
  const statesAt = (p, tol = 0) => sPoly.flatMap((ps, i) => (inPolygons(p, ps) || (tol && ps.some((r) => lineDist(p, r[0]) < tol)) ? [i] : []));

  // Flüsse
  const wantedR = {}; for (const [lv, l] of Object.entries(cfg.rivers)) for (const n of l) wantedR[n] = { lv: +lv, box: cfg.riverBox?.[n], also: cfg.riverAlso?.[n] };
  const riv = rivers({ bbox: cfg.bbox, zoom: cfg.zoom, fwd: b.fwd, wanted: wantedR, countryPolys: cPoly, buffer: cfg.riverBuffer ?? 24, tol: cfg.riverTol ?? 2.2 });
  const rOut = [];
  for (const [n, w] of Object.entries(wantedR)) {
    const r = riv[n]; if (!r) { console.warn('Fluss fehlt:', n); continue; }
    // Länder am Fluss, nach Länge: ab 10 km oder einem Zehntel des Laufs
    const cnt = {}; let tot = 0;
    for (const l of r.lines) for (let i = 1; i < l.length; i++) { const [a, z] = [l[i - 1], l[i]], d = Math.hypot(z[0] - a[0], z[1] - a[1]), n = Math.max(1, Math.round(d / 20)); for (let j = 0; j < n; j++) { const u = (j + 0.5) / n; tot += d / n; for (const s of statesAt([a[0] + (z[0] - a[0]) * u, a[1] + (z[1] - a[1]) * u], 12)) cnt[s] = (cnt[s] || 0) + d / n; } }
    const st = Object.entries(cnt).filter(([, c]) => c > 200 || c / tot > 0.1).sort((x, y) => y[1] - x[1]).map(([i]) => +i);
    rOut.push({ n, lv: w.lv, q: cfg.noQuizRivers?.includes(n) ? 0 : 1, s: st, l: encLines(r.lines), km: R(r.km), pts: r.lines.reduce((a, l) => a + l.length, 0), parts: r.lines.length });
  }
  console.log('Flüsse', rOut.length, rOut.map((r) => `${r.n} ${r.km}km/${r.parts}`).join(', '));

  // Seen
  const wantedL = {}; for (const [lv, l] of Object.entries(cfg.lakes)) for (const [n, at] of Object.entries(l)) wantedL[n] = { lv: +lv, at };
  const lak = await lakes({ bbox: cfg.bbox, zoom: cfg.lakeZoom || cfg.zoom, fwd: b.fwd, wanted: wantedL, countryPolys: cPoly, tol: cfg.lakeTol ?? 1.6 });
  const lOut = [];
  for (const [n, w] of Object.entries(wantedL)) { const l = lak[n]; if (!l) continue;
    const st = new Set(); for (const r of l.polys) for (const p of r[0]) for (const i of statesAt(p, 6)) st.add(i);
    lOut.push({ n, lv: w.lv, s: [...st], km2: +l.km2.toFixed(1), p: l.polys.map(encLines) }); }
  console.log('Seen', lOut.length, lOut.map((l) => `${l.n} ${l.km2}`).join(', '));

  // Gipfel
  const pk = []; for (const z of cfg.peakZooms || [10, 11]) { const t = tilesFor(cfg.bbox, z); fetchTiles(t); for (const x of t) for (const f of features(x, 'mountain_peak')) pk.push({ n: f.p.name, d: f.p['name:de'], e: +f.p.ele, ll: f.g[0][0] }); }
  const pOut = [];
  for (const [label, osmName, lo, la, lv] of cfg.peaks) {
    const is = (n) => n && (n === osmName || n.split(/[\/-] ?/).map((s) => s.trim()).includes(osmName));
    // Kleinere Gipfel stehen erst in den genaueren Kacheln
    if (!pk.some((p) => (is(p.n) || is(p.d)) && Math.hypot((p.ll[0] - lo) * 75, (p.ll[1] - la) * 111) < 9)) for (const z of [11, 13]) { const t = tilesFor([lo - 0.03, la - 0.02, lo + 0.03, la + 0.02], z); fetchTiles(t); for (const x of t) for (const f of features(x, 'mountain_peak')) pk.push({ n: f.p.name, d: f.p['name:de'], e: +f.p.ele, ll: f.g[0][0] }); }
    const c = pk.filter((p) => p.n === osmName || p.d === osmName || (p.n || '').split(/[\/-] ?/).map((s) => s.trim()).includes(osmName)).map((p) => ({ ...p, dist: Math.hypot((p.ll[0] - lo) * 75, (p.ll[1] - la) * 111) })).sort((x, y) => x.dist - y.dist)[0];
    if (!c || c.dist > 9) { console.warn('Gipfel fehlt:', label, c ? c.dist.toFixed(1) + ' km' : ''); continue; }
    const p = b.fwd(c.ll); pOut.push({ n: label, x: R(p[0]), y: R(p[1]), e: R(c.e || cfg.ele?.[label]), s: statesAt(p, 30), lv });
  }
  console.log('Gipfel', pOut.length, pOut.map((p) => `${p.n} ${p.e}`).join(', '));

  // Orte: [Name, x, y, Bezirk, Land, Einwohner, Stufe, kurios]
  const plOut = places.map((p) => { const [x, y] = b.fwd(p.ll); return [p.n, R(x), R(y), dIdx[p.d] ?? -1, sIdx[p.s], p.pop || 0, p.lv, p.odd ? 1 : 0]; }).sort((x, y) => x[6] - y[6] || y[5] - x[5]);
  const outside = plOut.filter((p) => !inPolygons([p[1], p[2]], cPoly)); if (outside.length) console.log('knapp außerhalb:', outside.map((p) => p[0]).join(', '));

  return {
    v: 1, id: cfg.id, name: cfg.name, in: cfg.in, w: b.w, h: b.h, org: [R(b.bboxM[0]), R(b.bboxM[3])], unit: 0.05, decay: cfg.decay, words: cfg.words, census: cfg.census ? 1 : 0,
    arcs: b.enc, kind: b.kind.join(''),
    outline: b.country[0].a,
    states: sKeys.map((k) => ({ n: cfg.states[k][0], k: cfg.states[k][1], pop: popS?.[k], cap: cfg.capitals?.[k], a: sOf[k].a })),
    districts: dKeys.map((k) => ({ n: districts[k].name, s: sIdx[dOf[k].p.s], pop: districts[k].pop, c: districts[k].city ? 1 : 0, lv: districts[k].lv, a: dOf[k].a })),
    rivers: rOut.map(({ n, lv, q, s, l }) => ({ n, lv, q, s, l })), lakes: lOut, peaks: pOut, places: plOut,
  };
}
