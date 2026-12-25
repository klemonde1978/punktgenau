// Spielregeln als reine Funktionen: Einstellungen, Ziele auslosen, messen, werten.
import { inPolys, nearestOnLines } from './geo.js';

export const COUNTRIES = [
  { id: 'at', n: 'Österreich', in: 'Österreich' },
  { id: 'de', n: 'Deutschland', in: 'Deutschland' },
  { id: 'ch', n: 'Schweiz', in: 'der Schweiz' },
];
export const KINDS = ['p', 'd', 's', 'r', 'l', 'm'];
export const TIMES = [10, 15, 20, 30, 45, 60, 0];
export const ROUNDS = [3, 5, 10];
export const MAX_PLAYERS = 10;

// Pausen in drei Stufen, Zeiten in ms. first und then: Countdown vor der ersten und vor jeder
// weiteren Runde, next: So lange nach der Auflösung geht es von selbst weiter, show: Tempo der Auflösung
export const PAUSES = [
  { n: 'Normal', first: 3200, then: 2000, next: 60000, show: 1 },
  { n: 'Kurz', first: 2000, then: 1500, next: 15000, show: 0.5 },
  { n: 'Fast keine', first: 1000, then: 1000, next: 8000, show: 0.2 },
];

// Einstellungen kurz benannt, weil sie bei jedem Lebenszeichen mitreisen:
// c Land, k gesucht, lv Schwierigkeit, st/di/wa/re Hilfen auf der Karte,
// hi Bundesland dazusagen, t Sekunden, n Runden, pa Pausen, sc Wertung, ct Steuerung
export const DEFAULTS = { c: 'at', k: ['p'], lv: 2, st: 1, di: 0, wa: 0, re: 0, hi: 0, t: 15, n: 5, pa: 0, sc: 'km', ct: 'tap' };

export const PRESETS = [
  { id: 'klassisch', n: 'Wie im Fernsehen', d: 'Nur der Umriss, das Männchen läuft per Steuerkreuz', set: { k: ['p'], lv: 1, st: 0, di: 0, wa: 0, re: 0, hi: 0, t: 30, sc: 'km', ct: 'pad' } },
  { id: 'gemuetlich', n: 'Gemütlich', d: 'Bekannte Orte, Bundesländer und Flüsse als Hilfe', set: { k: ['p'], lv: 1, st: 1, di: 0, wa: 1, re: 0, hi: 0, t: 30, sc: 'km', ct: 'tap' } },
  { id: 'bunt', n: 'Querfeldein', d: 'Orte, Bezirke, Flüsse, Seen und Berge gemischt', set: { k: ['p', 'd', 'r', 'l', 'm'], lv: 2, st: 1, di: 0, wa: 0, re: 0, hi: 0, t: 20, sc: 'km', ct: 'tap' } },
  { id: 'profi', n: 'Für Kenner', d: 'Schwere Orte, leerer Umriss, 10 Sekunden', set: { k: ['p'], lv: 3, st: 0, di: 0, wa: 0, re: 0, hi: 0, t: 10, sc: 'sp', ct: 'tap' } },
];

export function cleanSettings(s = {}) {
  const o = { ...DEFAULTS, ...s };
  if (!COUNTRIES.some((c) => c.id === o.c)) o.c = 'at';
  o.k = KINDS.filter((k) => Array.isArray(o.k) && o.k.includes(k));
  if (!o.k.length) o.k = ['p'];
  o.lv = Math.min(5, Math.max(1, o.lv | 0));
  for (const k of ['st', 'di', 'wa', 're', 'hi']) o[k] = o[k] ? 1 : 0;
  if (!TIMES.includes(o.t)) o.t = 15;
  if (!ROUNDS.includes(o.n)) o.n = 5;
  o.pa = Math.min(PAUSES.length - 1, Math.max(0, o.pa | 0));
  if (!['km', 'sp', 'one'].includes(o.sc)) o.sc = 'km';
  if (o.ct !== 'pad') o.ct = 'tap';
  return o;
}

export function presetOf(s) {
  const p = PRESETS.find((q) => Object.entries(q.set).every(([k, v]) => JSON.stringify(s[k]) === JSON.stringify(v)));
  return p ? p.id : '';
}

// ---------- Ziele ----------
const LEVEL = { 1: { 1: 1 }, 2: { 1: 0.25, 2: 0.75 }, 3: { 2: 0.2, 3: 0.8 }, 4: { 3: 0.25, 4: 0.75 } };

// Alle Ziele einer Art samt Gewicht für die Auslosung
export function pool(c, kind, lv) {
  if (kind === 'p') {
    if (lv === 5) return c.places.map((p, i) => [i, p.odd ? 1 : 0]).filter((e) => e[1]);
    const cnt = {};
    for (const p of c.places) cnt[p.lv] = (cnt[p.lv] || 0) + 1;
    return c.places.map((p, i) => [i, (LEVEL[lv][p.lv] || 0) / cnt[p.lv]]).filter((e) => e[1]);
  }
  if (kind === 'd') return c.districts.map((d, i) => [i, d.c ? 0 : 1]).filter((e) => e[1]);
  if (kind === 's') return c.states.map((_, i) => [i, 1]);
  const src = { r: c.rivers, l: c.lakes, m: c.peaks }[kind], max = lv >= 3 ? 3 : lv;
  return src.map((o, i) => [i, o.lv <= max && (kind !== 'r' || o.q) ? 1 : 0]).filter((e) => e[1]);
}

export function kindsFor(c, set) {
  const ks = set.k.filter((k) => pool(c, k, set.lv).length >= 3);
  return ks.length ? ks : ['p'];
}

function draw(list, rng) {
  let sum = 0;
  for (const e of list) sum += e[1];
  let r = rng() * sum;
  for (const e of list) { r -= e[1]; if (r <= 0) return e[0]; }
  return list[list.length - 1][0];
}

// Ziele für ein ganzes Spiel: Arten durchgemischt, Orte übers Land verteilt,
// nichts doppelt und möglichst nichts aus `avoid` (zuletzt Gespieltes)
export function buildDeck(c, set, rng = Math.random, avoid = new Set()) {
  const kinds = shuffle(kindsFor(c, set), rng), out = [], used = new Set();
  for (let i = 0; i < set.n; i++) {
    let kind = kinds[i % kinds.length];
    const free = (k, strict) => pool(c, k, set.lv).filter((e) => !used.has(k + e[0]) && (!strict || !avoid.has(k + e[0])));
    let list = free(kind, true);
    if (!list.length) list = free(kind, false);
    if (!list.length) { kind = 'p'; list = free('p', false); }
    let best = null, bestD = -1;
    for (let n = 0; n < 5; n++) {
      const q = [kind, draw(list, rng)], [x, y] = centerOf(c, q);
      let d = Infinity;
      for (const o of out) { const [ox, oy] = centerOf(c, o); d = Math.min(d, Math.hypot(x - ox, y - oy)); }
      if (d > bestD) { bestD = d; best = q; }
      if (!out.length) break;
    }
    used.add(best[0] + best[1]);
    out.push(best);
  }
  return out;
}

export function shuffle(a, rng = Math.random) {
  const o = [...a];
  for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  return o;
}

export function item(c, [k, i]) { return { p: c.places, d: c.districts, s: c.states, r: c.rivers, l: c.lakes, m: c.peaks }[k][i]; }

export function radiusKm(p) { return Math.min(9.5, Math.max(1, 0.9 + Math.sqrt(p.pop || 0) / 110)); }

export function centerOf(c, q) {
  const o = item(c, q);
  if (q[0] === 'p' || q[0] === 'm') return [o.x, o.y];
  if (q[0] === 'r') { const l = o.lines.reduce((a, b) => (b.length > a.length ? b : a)); return l[l.length >> 1]; }
  return inside(o);
}

// Ein Punkt, der sicher in der Fläche liegt (für Schilder und Mitspieler vom Computer)
function inside(o) {
  if (o.mid) return o.mid;
  const big = o.polys.reduce((a, b) => (areaOf(b[0]) > areaOf(a[0]) ? b : a)), [x0, y0, x1, y1] = boxOfRing(big[0]);
  let best = [(x0 + x1) / 2, (y0 + y1) / 2], bd = -1;
  const N = 14, edge = big.map((r) => [...r, r[0]]);
  for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
    const x = x0 + ((x1 - x0) * i) / N, y = y0 + ((y1 - y0) * j) / N;
    if (!inPolys(x, y, [big])) continue;
    const d = nearestOnLines(x, y, edge)[0];
    if (d > bd) { bd = d; best = [Math.round(x), Math.round(y)]; }
  }
  o.mid = best;
  return best;
}
const areaOf = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const boxOfRing = (r) => r.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);

// ---------- Messen und werten ----------
// Abstand in Kilometern und der Punkt am Ziel, zu dem gemessen wird
export function measure(c, q, x, y) {
  const o = item(c, q), u = c.unit;
  if (q[0] === 'p' || q[0] === 'm') {
    const km = Math.hypot(x - o.x, y - o.y) * u - (q[0] === 'p' ? radiusKm(o) : 2);
    return { km: round(km), x: o.x, y: o.y };
  }
  if (q[0] === 'r') { const [d, px, py] = nearestOnLines(x, y, o.lines); return { km: round(d * u - 1), x: px, y: py }; }
  if (inPolys(x, y, o.polys)) return { km: 0, x, y, in: true };
  const [d, px, py] = nearestOnLines(x, y, o.polys.flat().map((r) => [...r, r[0]]));
  return { km: round(d * u - (q[0] === 'l' ? 1 : 0)), x: px, y: py };
}
const round = (km) => Math.max(0, Math.round(km * 10) / 10);

// „Punktgenau“: bei Orten und Gipfeln ein wenig Spielraum, bei Flächen und Flüssen muss man treffen
export const bullKm = (c, q) => (q[0] === 'p' || q[0] === 'm' ? c.decay / 20 : 0);

export function pointsFor(km, decay) { return Math.round(1000 * Math.exp(-km / decay)); }

// Ergebnis einer Runde. guesses: {id: [x, y, ms]}
export function scoreRound(c, set, q, guesses) {
  const rows = Object.entries(guesses).filter(([, g]) => g).map(([id, g]) => {
    const m = measure(c, q, g[0], g[1]);
    let pts = pointsFor(m.km, c.decay), bonus = 0;
    if (set.sc === 'sp' && set.t) bonus = Math.round(200 * Math.max(0, 1 - g[2] / (set.t * 1000)) * (pts / 1000));
    return { id, g, km: m.km, tx: m.x, ty: m.y, in: !!m.in, ms: g[2], pts, bonus, bull: m.km <= bullKm(c, q) };
  });
  const best = Math.min(...rows.map((r) => r.km));
  for (const r of rows) {
    r.win = r.km === best;
    r.sum = set.sc === 'one' ? (r.win ? 1 : 0) : r.pts + r.bonus;
  }
  return rows.sort((a, b) => a.km - b.km || b.sum - a.sum || a.ms - b.ms);
}

// Zwischenstand nach den Runden 0..upTo. order: Spieler-IDs
export function standings(c, set, qs, gs, order, upTo = qs.length - 1) {
  const t = new Map(order.map((id) => [id, { id, sum: 0, km: 0, wins: 0, n: 0, bulls: 0, ms: 0, best: null, worst: null, rounds: [] }]));
  for (let r = 0; r <= upTo; r++) {
    const rows = scoreRound(c, set, qs[r], gs[r] || {});
    for (const row of rows) {
      const p = t.get(row.id);
      if (!p) continue;
      p.sum += row.sum; p.km += row.km; p.ms += row.ms; p.n++; p.wins += row.win && order.length > 1 ? 1 : 0; p.bulls += row.bull ? 1 : 0;
      if (!p.best || row.km < p.best.km) p.best = { km: row.km, r };
      if (!p.worst || row.km > p.worst.km) p.worst = { km: row.km, r };
      p.rounds[r] = row;
    }
  }
  const list = [...t.values()].sort((a, b) => b.sum - a.sum || b.n - a.n || a.km - b.km);
  list.forEach((p, i) => { const o = list[i - 1]; p.rank = o && o.sum === p.sum && o.n === p.n && Math.abs(o.km - p.km) < 0.05 ? o.rank : i + 1; });
  return list;
}

export function awards(c, qs, list) {
  const act = list.filter((p) => p.n), out = [];
  if (act.length < 2) return out;
  const name = (r) => item(c, qs[r]).n;
  const best = [...act].sort((a, b) => a.best.km - b.best.km)[0];
  out.push({ id: best.id, t: 'Präzisester Tipp', d: `${fmtKm(best.best.km)} bei ${name(best.best.r)}` });
  const worst = [...act].sort((a, b) => b.worst.km - a.worst.km)[0];
  if (worst.worst.km > c.decay) out.push({ id: worst.id, t: 'Weitester Ausflug', d: `${fmtKm(worst.worst.km)} bei ${name(worst.worst.r)}` });
  const fast = act.filter((p) => p.n >= Math.ceil(qs.length / 2)).sort((a, b) => a.ms / a.n - b.ms / b.n)[0];
  if (fast) out.push({ id: fast.id, t: 'Schnellster Finger', d: `im Schnitt ${(fast.ms / fast.n / 1000).toFixed(1).replace('.', ',')} Sekunden` });
  const wins = [...act].sort((a, b) => b.wins - a.wins)[0];
  if (wins.wins > 1) out.push({ id: wins.id, t: 'Meiste Rundensiege', d: `${wins.wins} von ${qs.length} Runden` });
  return out;
}

export function fmtKm(km) {
  if (km < 0.05) return '0 km';
  return `${km < 10 ? km.toFixed(1).replace('.', ',') : Math.round(km)} km`;
}

export const fmtInt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f'); // geschütztes schmales Leerzeichen

// ---------- Mitspieler vom Computer ----------
// Rät um das Ziel herum; `skill` 0 (planlos) bis 1 (fast allwissend)
export function botGuess(c, q, skill, secs, rng) {
  const [x, y] = centerOf(c, q), o = item(c, q);
  const known = rng() < 0.25 + 0.6 * skill;
  const spread = (known ? 9 + 26 * (1 - skill) : 45 + 75 * (1 - skill)) * (c.decay / 60) / c.unit;
  for (let n = 0; n < 40; n++) {
    const a = rng() * Math.PI * 2, r = spread * Math.sqrt(-Math.log(1 - rng() * 0.98));
    let gx = x + Math.cos(a) * r, gy = y + Math.sin(a) * r;
    if (known && o.polys && rng() < 0.6) { gx = x + Math.cos(a) * r * 0.25; gy = y + Math.sin(a) * r * 0.25; }
    if (inPolys(gx, gy, c.outline)) return [Math.round(gx), Math.round(gy), Math.round(botMs(secs, rng))];
  }
  return [Math.round(x), Math.round(y), Math.round(botMs(secs, rng))];
}
const botMs = (secs, rng) => 1000 * Math.min((secs || 20) * 0.92, 2.5 + rng() * Math.min(9, (secs || 20) * 0.6));

// Kleiner Zufallsgenerator mit Startwert, damit alle Geräte dasselbe rechnen
export function seeded(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
