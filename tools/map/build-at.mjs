// Baut data/at.json. Aufruf: node build-at.mjs
import fs from 'node:fs';
import cfg from './at.mjs';
import { buildBorders, rings } from './borders.mjs';
import { inPolygons, gz } from './lib.mjs';
import { loadAdmin, loadPlaces } from './places-at.mjs';
import { finish } from './finish.mjs';

const admin = loadAdmin();
const b = await buildBorders(admin.feats, cfg.proj, { interval: cfg.interval });
const { rows, osm } = loadPlaces(cfg, admin);

const dPoly = Object.fromEntries(b.districts.map((d) => [d.p.d, rings(d.a, b.arcs)]));
const sPoly = Object.fromEntries(b.states.map((s) => [s.p.s, rings(s.a, b.arcs)]));

// Orte
const nameCount = {}; for (const r of rows) nameCount[r.off] = (nameCount[r.off] || 0) + 1;
const easy = new Set(cfg.easy), med = new Set(cfg.medium), odd = new Set(cfg.odd); const usedE = new Set(), usedM = new Set(), usedO = new Set();
const places = []; const dropped = [];
for (const r of rows) {
  const rn = cfg.rename[r.off]; const label = rn ? rn[0] : r.off; const pop = admin.popG[r.iso] ?? admin.byName[r.off];
  if (!pop) { dropped.push(r.off + ' (aufgelöst)'); continue; }
  const compound = /-/.test(label) && !/^(Groß|Klein|Ober|Unter|Neu|Alt|Deutsch|Attnang|Bad|Hinter|Vorder)-/.test(label) && !['Kötschach-Mauthen', 'Attnang-Puchheim', 'Rohrbach-Berg'].includes(label);
  if (!r.hit || (compound && !odd.has(r.off))) { dropped.push(r.off); continue; }
  if (nameCount[r.off] > 1) { dropped.push(r.off + ' (doppelt)'); continue; }
  let lv = pop >= cfg.mediumPop ? 2 : pop >= cfg.hardPop ? 3 : 4;
  if (med.has(r.off) || med.has(label)) { lv = 2; usedM.add(r.off).add(label); }
  if (easy.has(r.off) || easy.has(label)) { lv = 1; usedE.add(r.off).add(label); }
  const o = odd.has(r.off) || odd.has(label); if (o) usedO.add(r.off).add(label);
  places.push({ n: label, ll: r.hit.ll, d: r.iso === '90001' ? '900' : r.iso.slice(0, 3), s: r.iso[0], pop, lv, odd: o });
}
for (const [n, st, label] of cfg.oddPlaces) {
  const c = osm.filter((p) => p.n === n && inPolygons(b.fwd(p.ll), sPoly[st]));
  if (c.length !== 1) { console.warn('kurios:', n, c.length, 'Treffer'); if (!c.length) continue; }
  const u = b.fwd(c[0].ll); const d = Object.keys(dPoly).find((k) => inPolygons(u, dPoly[k]));
  places.push({ n: label || n, ll: c[0].ll, d, s: String(st), pop: 0, lv: 5, odd: true });
}
const miss = (set, used) => [...set].filter((n) => !used.has(n));
console.log('Orte', places.length, 'Stufen', [1, 2, 3, 4, 5].map((l) => places.filter((p) => p.lv === l).length).join('/'), 'kurios', places.filter((p) => p.odd).length);
console.log('fehlt leicht:', miss(easy, usedE).join(', ') || '-', '| mittel:', miss(med, usedM).join(', ') || '-', '| kurios:', miss(odd, usedO).join(', ') || '-');
console.log('weggelassen', dropped.length, dropped.filter((x) => /doppelt/.test(x)).join(', '));

const json = await finish(cfg, b, { places, districts: admin.districts, popS: admin.popS });
fs.mkdirSync('../../data', { recursive: true });
fs.writeFileSync('../../data/at.json', JSON.stringify(json));
console.log('at.json', JSON.stringify(json).length, 'gz', gz(JSON.stringify(json)));
