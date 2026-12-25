import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { decode, inPolys } from '../src/geo.js';
import * as G from '../src/game.js';

const load = (id) => decode(JSON.parse(fs.readFileSync(new URL(`../data/${id}.json`, import.meta.url))));
const ids = G.COUNTRIES.map((c) => c.id).filter((id) => fs.existsSync(new URL(`../data/${id}.json`, import.meta.url)));
const at = load('at');
const find = (n) => ['p', at.places.findIndex((p) => p.n === n)];
const pos = (n) => { const p = at.places.find((o) => o.n === n); return [p.x, p.y]; };

test('Entfernungen stimmen mit der Wirklichkeit überein', () => {
  const dist = (a, b) => { const [x, y] = pos(a), [u, v] = pos(b); return Math.hypot(x - u, y - v) * at.unit; };
  assert.ok(Math.abs(dist('Wien', 'Salzburg') - 252) < 6, `Wien-Salzburg ${dist('Wien', 'Salzburg')}`);
  assert.ok(Math.abs(dist('Wien', 'Bregenz') - 500) < 10, `Wien-Bregenz ${dist('Wien', 'Bregenz')}`);
  assert.ok(Math.abs(dist('Graz', 'Klagenfurt am Wörthersee') - 100) < 8);
  assert.ok(Math.abs(dist('Linz', 'Steyr') - 30) < 5);
});

test('Treffer im Ort zählt als 0 km, daneben zählt ab dem Ortsrand', () => {
  const [x, y] = pos('Wien');
  assert.equal(G.measure(at, find('Wien'), x + 100, y).km, 0);
  const m = G.measure(at, find('Wien'), x - 1000, y);
  assert.ok(Math.abs(m.km - 40.5) < 0.2, String(m.km));
});

test('Bezirk, Bundesland, See: drinnen 0 km, draußen Abstand zur Grenze', () => {
  const d = ['d', at.districts.findIndex((o) => o.n.startsWith('Gmunden'))];
  assert.ok(d[1] >= 0);
  const [x, y] = G.centerOf(at, d);
  assert.equal(G.measure(at, d, x, y).km, 0);
  const s = ['s', at.states.findIndex((o) => o.n === 'Tirol')];
  assert.equal(G.measure(at, s, ...pos('Innsbruck')).km, 0);
  assert.ok(G.measure(at, s, ...pos('Wien')).km > 200);
  const l = ['l', at.lakes.findIndex((o) => o.n === 'Attersee')];
  assert.equal(G.measure(at, l, ...G.centerOf(at, l)).km, 0);
  assert.ok(G.measure(at, l, ...pos('Gmunden')).km < 30);
});

test('Fluss: gemessen wird zum nächsten Punkt am Wasser', () => {
  const r = ['r', at.rivers.findIndex((o) => o.n === 'Donau')];
  assert.ok(G.measure(at, r, ...pos('Linz')).km < 3);
  assert.ok(G.measure(at, r, ...pos('Graz')).km > 100);
});

test('Punkte fallen mit der Entfernung', () => {
  assert.equal(G.pointsFor(0, 60), 1000);
  assert.ok(G.pointsFor(10, 60) > G.pointsFor(30, 60));
  assert.ok(G.pointsFor(400, 60) < 5);
});

test('Wer näher dran ist, gewinnt die Runde; Gleichstand teilt sich den Sieg', () => {
  const q = find('Linz'), [x, y] = pos('Linz'), set = G.cleanSettings();
  const rows = G.scoreRound(at, set, q, { a: [x + 900, y, 3000], b: [x + 400, y, 9000], c: null });
  assert.deepEqual(rows.map((r) => r.id), ['b', 'a']);
  assert.ok(rows[0].win && !rows[1].win);
  const tie = G.scoreRound(at, set, q, { a: [x, y, 3000], b: [x + 10, y, 9000] });
  assert.ok(tie.every((r) => r.win && r.km === 0));
  const one = G.scoreRound(at, G.cleanSettings({ sc: 'one' }), q, { a: [x + 900, y, 3000], b: [x + 400, y, 9000] });
  assert.deepEqual(one.map((r) => r.sum), [1, 0]);
});

test('Tempobonus nur, wenn er eingeschaltet ist', () => {
  const q = find('Linz'), [x, y] = pos('Linz');
  assert.equal(G.scoreRound(at, G.cleanSettings(), q, { a: [x, y, 0] })[0].sum, 1000);
  assert.equal(G.scoreRound(at, G.cleanSettings({ sc: 'sp' }), q, { a: [x, y, 0] })[0].sum, 1200);
  assert.equal(G.scoreRound(at, G.cleanSettings({ sc: 'sp' }), q, { a: [x, y, 15000] })[0].sum, 1000);
});

for (const id of ids) {
  const c = load(id);
  test(`${id}: Auslosung ohne Doppelte, für jede Einstellung genug Ziele`, () => {
    const rng = G.seeded(`x${id}`);
    for (const lv of [1, 2, 3, 4, 5]) for (const k of G.KINDS) for (const n of G.ROUNDS) {
      const set = G.cleanSettings({ c: id, lv, k: [k], n });
      const deck = G.buildDeck(c, set, rng);
      assert.equal(deck.length, n);
      assert.equal(new Set(deck.map((q) => q.join(''))).size, n, `${lv} ${k} ${n}`);
      for (const q of deck) assert.ok(G.item(c, q)?.n, `${q}`);
    }
  });
  test(`${id}: Computer-Tipps liegen im Land, Ziele auch`, () => {
    const rng = G.seeded('bot');
    for (const k of G.KINDS) for (const q of G.buildDeck(c, G.cleanSettings({ c: id, k: [k], lv: 3, n: 10 }), rng)) {
      const [x, y, ms] = G.botGuess(c, q, 0.5, 15, rng);
      assert.ok(ms > 1000 && ms < 15000);
      assert.ok(inPolys(x, y, c.outline) || k === 'l' || k === 'r' || k === 'm' || k === 'p');
    }
  });
  test(`${id}: Orte liegen im richtigen Bundesland`, () => {
    let bad = 0;
    for (const p of c.places) if (G.measure(c, ['s', p.s], p.x, p.y).km > 1) bad++;
    assert.ok(bad <= c.places.length * 0.003, `${bad} Orte falsch`);
  });
}

test('Mischen verteilt die Arten gleichmäßig', () => {
  const deck = G.buildDeck(at, G.cleanSettings({ k: ['p', 'r', 'm'], n: 10 }), G.seeded('m'));
  const n = {}; for (const [k] of deck) n[k] = (n[k] || 0) + 1;
  assert.ok(Object.values(n).every((v) => v >= 3));
});

test('Zwischenstand und Auszeichnungen', () => {
  const qs = [find('Linz'), find('Wien')], [lx, ly] = pos('Linz'), [wx, wy] = pos('Wien');
  const gs = [{ a: [lx, ly, 2000], b: [lx + 4000, ly, 4000] }, { a: [wx - 900, wy, 2500], b: [wx, wy, 9000] }];
  const list = G.standings(at, G.cleanSettings(), qs, gs, ['a', 'b', 'z']);
  assert.deepEqual(list.map((p) => p.id), ['a', 'b', 'z']);
  assert.equal(list[2].sum, 0);
  assert.equal(list[0].wins, 1);
  const aw = G.awards(at, qs, list);
  assert.ok(aw.some((w) => w.t === 'Weitester Ausflug' && w.id === 'b'));
  assert.ok(aw.some((w) => w.t === 'Schnellster Finger' && w.id === 'a'));
});

test('Einstellungen aus dem Netz werden bereinigt', () => {
  const s = G.cleanSettings({ c: 'xx', k: ['q', 'r'], lv: 99, t: 17, n: 4, sc: '<b>', ct: 1 });
  assert.deepEqual([s.c, s.k, s.lv, s.t, s.n, s.sc, s.ct], ['at', ['r'], 5, 15, 5, 'km', 'tap']);
  assert.equal(G.presetOf({ ...G.DEFAULTS, ...G.PRESETS[2].set }), 'bunt');
});

test('Pausen haben drei Stufen, voreingestellt ist die normale', () => {
  assert.deepEqual([undefined, 1, 2, 7, -3, 'x'].map((pa) => G.cleanSettings({ pa }).pa), [0, 1, 2, 2, 0, 0]);
});
