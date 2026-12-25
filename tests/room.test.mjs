import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { decode } from '../src/geo.js';
import { Room, newCode, cleanCode, cleanName } from '../src/room.js';

const at = decode(JSON.parse(fs.readFileSync(new URL('../data/at.json', import.meta.url))));

// Ein simuliertes Netz mit Laufzeit, Verlust und verstellten Uhren
class World {
  constructor({ lag = 80, loss = 0 } = {}) { this.out = false; this.t = 1e12; this.q = []; this.nodes = new Map(); this.lag = lag; this.loss = loss; this.cut = new Set(); this.max = 0; }
  add(id, o = {}) {
    const w = this, skew = o.skew || 0;
    const net = { ready: this.t + skew, send(m) { const s = JSON.stringify(m); w.max = Math.max(w.max, s.length); if (w.cut.has(id) || w.out) return; for (const other of w.nodes.keys()) if (other !== id && Math.random() >= w.loss) w.q.push([w.t + w.lag * (0.5 + Math.random()), other, id, s]); }, leave() { for (const other of w.nodes.keys()) if (other !== id) w.q.push([w.t + w.lag, other, id, null]); w.nodes.delete(id); } };
    const room = new Room({ id, net, name: o.name ?? id, fig: o.fig ?? 0, host: o.host, tv: o.tv, set: o.set, saved: o.saved, country: () => at, now: () => w.t + skew });
    room.net = net;
    this.nodes.set(id, room);
    return room;
  }
  run(ms) {
    for (const end = this.t + ms; this.t < end;) {
      this.t += 50;
      const due = this.q.filter((e) => e[0] <= this.t).sort((a, b) => a[0] - b[0]);
      this.q = this.q.filter((e) => e[0] > this.t);
      for (const [, to, from, s] of due) { const n = this.nodes.get(to); if (!n || this.cut.has(to) || this.cut.has(from)) continue; if (s === null) n.gone(from); else n.hear(from, JSON.parse(s)); }
      for (const n of this.nodes.values()) if (!n.frozen) n.tick();
    }
  }
}
const names = (r) => r.S.pl.map((p) => p.n);

test('Zehn Leute und ein Fernseher spielen ein ganzes Spiel', () => {
  const w = new World({ lag: 120, loss: 0.04 });
  const tv = w.add('tv', { host: true, tv: true });
  const ps = [];
  for (let i = 0; i < 10; i++) { ps.push(w.add(`p${i}`, { name: `Spieler ${i}`, fig: 0, skew: (i - 5) * 60000 })); w.run(i ? 300 : 2500); }
  w.run(3000);
  const late = w.add('zu-viel', { name: 'Elfter' });
  w.run(2500);
  assert.equal(tv.S.pl.length, 10);
  assert.equal(late.idx, -1);
  assert.equal(new Set(tv.S.pl.map((p) => p.f)).size, 10, 'jedes Männchen nur einmal');
  assert.equal(tv.S.b, 'p0', 'wer zuerst da ist, leitet das Spiel');
  ps[3].ask('start'); w.run(1000);
  assert.equal(tv.S.ph, 'lobby', 'nur die Spielleitung darf starten');
  ps[0].ask('set', { n: 3, t: 10 }); ps[0].ask('start'); w.run(300);
  for (let r = 0; r < tv.S.set.n; r++) {
    w.run(1600);
    assert.ok(ps.every((p) => p.S.ph === 'play' && p.S.r === r), `Runde ${r}: ${ps.map((p) => p.S.ph + p.S.r)}`);
    assert.ok(!ps[0].lock(1, 1), 'vor dem Start geht kein Tipp');
    w.run(2700);
    assert.ok(ps.every((p) => p.phase() === 'guess'));
    const left = ps.map((p) => p.timeLeft());
    assert.ok(Math.max(...left) - Math.min(...left) < 400, `Uhren laufen gleich: ${left}`);
    ps.forEach((p, i) => { if (i !== 9) assert.ok(p.lock(1000 * i, 2000)); });
    w.run(1200);
    assert.equal(tv.S.ph, 'play', 'es fehlt noch ein Tipp');
    assert.ok(!ps[0].lock(5, 5), 'zweiter Tipp zählt nicht');
    ps[9].lock(4000, 4000); w.run(2500);
    assert.ok(ps.every((p) => p.S.ph === 'show'), 'alle sehen die Auflösung');
    const S = ps[4].S; for (let i = 0; i < 10; i++) assert.equal(S.gs[r][S.pl.findIndex((p) => p.i === `p${i}`)][0], i === 9 ? 4000 : 1000 * i);
    ps[0].ask('next', ps[0].key); w.run(r === tv.S.set.n - 1 ? 2500 : 300);
  }
  assert.equal(tv.S.set.t, 10);
  assert.ok(ps.every((p) => p.S.ph === 'end'));
  assert.ok(w.max < 4096, `Nachricht zu groß: ${w.max}`);
});

test('Zehn Runden mit zehn Leuten bleiben unter 4 KB', () => {
  const w = new World();
  const h = w.add('host1234', { host: true, name: 'Maximiliane-Th', set: { n: 10, t: 10, k: ['p', 'd', 's', 'r', 'l', 'm'] } });
  for (let i = 0; i < 9; i++) w.add(`gast-${i}xy`, { name: `Österreicher ${i}`.slice(0, 14) });
  w.run(3000); h.ask('start'); w.run(200);
  for (let r = 0; r < 10; r++) { w.run(3600); for (const n of w.nodes.values()) n.lock(11000 + r, 5000 + r); w.run(600); h.ask('next', h.key); w.run(500); }
  assert.equal(h.S.ph, 'end');
  assert.ok(w.max < 4096, `größte Nachricht ${w.max}`);
});

test('Zeit läuft ab: Runde endet auch ohne alle Tipps', () => {
  const w = new World();
  const a = w.add('a', { host: true, set: { t: 10, n: 3 } }), b = w.add('b');
  w.run(1500); a.ask('start'); w.run(4000);
  a.lock(100, 100); w.run(12000);
  assert.equal(b.S.ph, 'show');
  assert.equal(b.S.gs[0][1], 0);
});

test('Leitung fällt mitten in der Runde aus, das Spiel geht weiter', () => {
  const w = new World();
  const a = w.add('a', { host: true, set: { t: 60, n: 3 } }), b = w.add('b', { skew: 90000 }); w.run(500); const c = w.add('c', { skew: -5000 });
  w.run(2000); a.ask('start'); w.run(4000);
  b.lock(1, 2); c.lock(3, 4); w.run(500);
  w.cut.add('a'); a.frozen = true;
  const before = c.timeLeft();
  w.run(9000);
  assert.equal(b.S.by, 'b'); assert.equal(c.S.by, 'b');
  assert.equal(c.S.ph, 'show', 'die übrigen haben getippt, also wird aufgelöst');
  assert.ok(before > 0);
  w.run(8000);
  assert.equal(c.S.b, 'b', 'auch die Spielleitung wandert weiter');
  b.ask('next', b.key); w.run(1000);
  assert.equal(c.S.r, 1);
  assert.notDeepEqual(c.S.q[1], c.S.q[0]);
  // Das alte Gerät wacht wieder auf und ordnet sich ein
  w.cut.delete('a'); a.frozen = false; w.run(3000);
  assert.equal(a.S.by, 'b'); assert.ok(!a.lead);
  assert.equal(a.S.r, 1);
  assert.equal(a.S.pl.find((p) => p.i === 'a').o, 1);
});

test('Ein Gast schläft eine Minute und wacht auf: Er reißt nichts an sich', () => {
  const w = new World();
  const a = w.add('a', { host: true, set: { t: 10, n: 3 } }), b = w.add('b', { skew: 3000 }); w.run(500); const c = w.add('c');
  w.run(1500); a.ask('start'); w.run(4000);
  c.frozen = true; w.cut.add('c'); a.lock(1, 1); b.lock(2, 2); w.run(20000);
  assert.equal(a.S.ph, 'show'); a.ask('next', a.key); w.run(1000); assert.equal(a.S.r, 1);
  // Aufwachen: erst ein paar Takte ohne Netz, dann ist die Leitung wieder da
  c.frozen = false; w.run(3000);
  assert.ok(!c.lead, 'der Gast übernimmt nicht mit altem Stand');
  w.cut.delete('c'); w.run(2500);
  assert.equal(a.S.e, 1); assert.equal(a.S.r, 1); assert.equal(c.S.r, 1); assert.equal(c.S.by, 'a');
  assert.equal(c.S.pl.find((p) => p.i === 'c').o, 1);
});

test('Netz fällt für alle aus: Niemand löst vorzeitig auf, danach geht es weiter', () => {
  const w = new World();
  const all = ['a', 'b', 'c'].map((id) => w.add(id, { host: id === 'a', set: { t: 60, n: 3 } })), [a, b, c] = all;
  w.run(2500); a.ask('start'); w.run(4000); b.lock(1, 2); w.run(400);
  w.out = true; w.run(1500); for (const r of all) r.net.state = 'weg';
  c.lock(3, 4); w.run(20000);
  assert.ok(all.every((r) => r.S.ph === 'play' && r.S.by === 'a'), 'alle warten ab');
  w.out = false; for (const r of all) r.net.state = 'da'; w.run(3000);
  assert.deepEqual(a.S.gs[0].map((g) => !!g), [false, true, true]);
  a.lock(5, 5); w.run(800);
  assert.ok(all.every((r) => r.S.ph === 'show' && r.S.gs[0].every(Boolean)));
});

test('Wieder verbunden: Das Gerät meldet sich sofort', () => {
  const w = new World(), a = w.add('a', { host: true }), sent = [];
  w.run(5000);
  a.net.state = 'weg'; w.run(1000);
  const { send } = a.net; a.net.send = (m) => { sent.push(w.t); send(m); };
  a.net.state = 'da'; const t = w.t; w.run(1000);
  assert.ok(sent[0] - t <= 100 && sent.length === 3, `gemeldet nach ${sent.map((x) => x - t)}`);
});

test('Leitung wechselt sofort, wenn das führende Handy in den Hintergrund geht', () => {
  const w = new World();
  const a = w.add('a', { host: true }), b = w.add('b'); w.run(500); const c = w.add('c');
  w.run(1500); a.setMe({ away: true }); w.run(600);
  assert.equal(c.S.by, 'b');
  a.setMe({ away: false }); w.run(600);
  assert.equal(a.S.by, 'b'); assert.equal(a.S.b, 'a', 'die Spielleitung bleibt aber');
  a.ask('set', { n: 10 }); w.run(500);
  assert.equal(c.S.set.n, 10);
});

test('Alle anderen weg: Das letzte Gerät im Hintergrund behält den Stand', () => {
  const w = new World();
  const a = w.add('a', { host: true }); w.run(500); a.setMe({ away: true }); w.run(30000);
  assert.ok(a.lead); assert.equal(a.S.pl.length, 1);
});

test('Verlassen, Wiederkommen, später Dazustoßen', () => {
  const w = new World();
  const a = w.add('a', { host: true, set: { t: 20, n: 3 } }), b = w.add('b', { fig: 4 });
  w.run(1500); a.ask('start'); w.run(3500);
  b.lock(7, 7); w.run(300); b.leave(); w.run(400);
  assert.equal(a.S.pl[1].o, 0);
  const c = w.add('c', { name: 'Spät' }); w.run(1200);
  assert.deepEqual(names(c), ['a', 'b', 'Spät']);
  assert.ok(c.lock(9, 9), 'wer dazukommt, darf gleich mitraten'); w.run(300);
  const b2 = w.add('b', { fig: 4 }); w.run(1200);
  assert.deepEqual(b2.myGuess(), [7, 7, b2.myGuess()[2]], 'nach dem Neuladen ist der Tipp noch da');
  a.lock(1, 1); w.run(500);
  assert.equal(b2.S.ph, 'show');
});

test('Gleiche Männchen werden aufgeteilt, Wechsel geht nur auf freie', () => {
  const w = new World();
  const a = w.add('a', { host: true, fig: 3 }), b = w.add('b', { fig: 3 });
  w.run(1500);
  assert.notEqual(a.S.pl[0].f, a.S.pl[1].f);
  assert.equal(b.me.f, b.S.pl[1].f);
  b.setMe({ fig: 3 }); w.run(1500);
  assert.notEqual(b.S.pl[1].f, 3);
  b.setMe({ fig: 9 }); w.run(1000);
  assert.equal(a.S.pl[1].f, 9);
});

test('Computer-Mitspieler tippen von selbst', () => {
  const w = new World();
  const a = w.add('a', { host: true, set: { t: 15, n: 3 } });
  w.run(300); a.ask('bot', 2); w.run(100); a.ask('bot', 3); w.run(100); a.ask('start'); w.run(3400);
  a.lock(5, 5); w.run(300);
  assert.equal(a.S.ph, 'show');
  assert.ok(a.S.gs[0].every((g) => g));
});

test('Fast keine Pausen: kaum Countdown, und die nächste Runde kommt von selbst', () => {
  const w = new World();
  const a = w.add('a', { host: true, set: { t: 10, n: 3, pa: 2 } }), b = w.add('b');
  w.run(1500); a.ask('start'); w.run(1300);
  assert.equal(b.phase(), 'guess', 'nach gut einer Sekunde geht es los');
  a.lock(1, 1); b.lock(2, 2); w.run(1000);
  assert.equal(b.S.ph, 'show');
  w.run(5000);
  assert.equal(b.S.r, 0, 'Zeit zum Anschauen bleibt');
  w.run(4000);
  assert.deepEqual([b.S.r, b.phase()], [1, 'guess'], 'ohne dass jemand tippt');
});

test('Wer allein spielt, wird nie gedrängt', () => {
  const w = new World();
  const a = w.add('a', { host: true, set: { t: 10, n: 3, pa: 2 } });
  w.run(300); a.ask('bot', 2); w.run(100); a.ask('start'); w.run(1300);
  a.lock(1, 1); w.run(90000);
  assert.deepEqual([a.S.ph, a.S.r], ['show', 0]);
});

test('Allein lässt sich der Countdown überspringen, die Bedenkzeit bleibt voll', () => {
  const w = new World();
  const a = w.add('a', { host: true, set: { t: 15, n: 3 } });
  w.run(300); a.ask('start'); w.run(300);
  assert.equal(a.phase(), 'ready');
  a.ask('go', a.key); w.run(100);
  assert.equal(a.phase(), 'guess');
  assert.ok(a.timeLeft() > 14500, `${a.timeLeft()} ms übrig`);
});

test('Zu zweit startet niemand früher', () => {
  const w = new World();
  const a = w.add('a', { host: true, set: { t: 15, n: 3 } }), b = w.add('b');
  w.run(1500); a.ask('start'); w.run(600); a.ask('go', a.key); w.run(600);
  assert.deepEqual([a.phase(), b.phase()], ['ready', 'ready']);
});

test('Beeilung: Langsame haben noch fünf Sekunden, ihr Tipp zählt', () => {
  const w = new World();
  const a = w.add('a', { host: true, set: { t: 60, n: 3 } }), b = w.add('b');
  w.run(1500); a.ask('start'); w.run(3700);
  assert.equal(a.phase(), 'guess');
  a.lock(1, 1); w.run(300);
  assert.ok(!a.canRush()); a.ask('rush', a.key); w.run(300);
  assert.ok(b.timeLeft() > 50000, 'die ersten fünf Sekunden gehören allen');
  w.run(5000);
  b.ask('rush', b.key); w.run(300);
  assert.ok(b.timeLeft() > 45000, 'drängen darf nur, wer das Spiel leitet');
  assert.ok(a.canRush()); a.ask('rush', a.key); w.run(300);
  assert.ok(b.timeLeft() > 4000 && b.timeLeft() <= 5000, `${b.timeLeft()} ms übrig`);
  assert.ok(!a.canRush(), 'einmal reicht');
  const { dl } = a.S; w.run(1500); a.ask('rush', a.key); w.run(300);
  assert.equal(a.S.dl, dl, 'noch einmal drücken verlängert nichts');
  assert.ok(b.lock(2, 2)); w.run(500);
  assert.equal(b.S.ph, 'show');
  assert.ok(b.S.gs[0].every((g) => g));
});

test('Beeilung ohne Zeitlimit: Wer einschläft, hält niemanden auf', () => {
  const w = new World();
  const a = w.add('a', { host: true, set: { t: 0, n: 3 } }), b = w.add('b');
  w.run(1500); a.ask('start'); w.run(3700); a.lock(1, 1); w.run(60000);
  assert.deepEqual([a.S.ph, b.timeLeft()], ['play', null]);
  a.ask('rush', a.key); w.run(300);
  assert.ok(b.timeLeft() > 4000 && b.timeLeft() <= 5000);
  w.run(7000);
  assert.deepEqual([b.S.ph, b.S.gs[0][1]], ['show', 0]);
  a.ask('next', a.key); w.run(2600);
  assert.deepEqual([b.phase(), b.timeLeft()], ['guess', null], 'die nächste Runde hat wieder kein Limit');
});

test('Weg vom Spiel: nur wer vor dem Tippen wechselt, wird erwähnt', () => {
  const w = new World();
  const a = w.add('a', { host: true, set: { t: 30, n: 3 } }), b = w.add('b'); w.run(500); const c = w.add('c');
  w.run(1500); a.ask('start'); w.run(3500);
  c.lock(1, 1); w.run(200);
  for (const p of [b, c]) { p.leftPage(); p.setMe({ away: true }); }
  w.run(500); for (const p of [b, c]) p.setMe({ away: false });
  w.run(400);
  assert.equal(a.S.pl[1].c, 0); assert.equal(a.S.pl[2].c, undefined);
});

test('Entfernen aus dem Raum', () => {
  const w = new World();
  const a = w.add('a', { host: true }), b = w.add('b'); w.run(1500);
  a.ask('kick', 'b'); w.run(800);
  assert.ok(b.kicked); assert.deepEqual(names(a), ['a']);
});

test('Neuladen der Leitung, wenn sonst niemand da ist', () => {
  const w = new World();
  let saved; const a = w.add('a', { host: true, set: { t: 0, n: 3 } });
  a.o.onSave = (s) => { saved = s; };
  a.ask('bot', 1); a.ask('start'); w.run(4000); a.lock(5, 6); w.run(500);
  assert.equal(a.S.ph, 'show'); a.leave(); w.nodes.clear();
  const b = w.add('a', { saved }); w.run(5000);
  assert.ok(b.lead); assert.equal(b.S.ph, 'show'); assert.deepEqual(b.S.gs[0][0].slice(0, 2), [5, 6]);
});

test('Codes und Namen', () => {
  for (let i = 0; i < 50; i++) assert.match(newCode(), /^[A-HK-NPR-Z]{4}$/);
  assert.equal(cleanCode(' kf-ux9z'), 'KFUX');
  assert.equal(cleanName('  Anna\u202e\n Lena  und noch mehr'), 'Anna Lena und ');
});
