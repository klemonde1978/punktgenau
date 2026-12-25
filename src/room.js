// Der Spielraum. Jedes Gerät schickt laufend sein eigenes „Lebenszeichen“ (Name,
// Männchen, Tipp, Wunsch). Genau ein Gerät, die Leitung, führt daraus den
// gemeinsamen Spielstand S und hängt ihn an sein Lebenszeichen an. Fällt die
// Leitung aus, übernimmt das nächste Gerät mit dem letzten bekannten Stand.
import { buildDeck, botGuess, cleanSettings, seeded, MAX_PLAYERS, DEFAULTS, PAUSES } from './game.js';

export const VERSION = 1;
export const FIG_COUNT = 12;
const BEAT = 2000, GONE = 7500, GRACE = 1500, BOSS_GONE = 5000, RUSH = 5000;

export const newId = (n = 8) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return [...a].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b & 31]).join(''); };
const LETTERS = 'ABCDEFGHKLMNPRSTUVWXYZ'; // ohne I, J, O, Q (leicht zu verwechseln)
export const newCode = () => { const a = new Uint8Array(4); crypto.getRandomValues(a); return [...a].map((b) => LETTERS[b % LETTERS.length]).join(''); };
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
export const cleanName = (s) => String(s || '').replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').replace(/\s+/g, ' ').trimStart().slice(0, 14);

export class Room {
  // o: {id, net, tv, name, fig, host, saved, country(id) -> Karte oder null, recent, now, onChange}
  constructor(o) {
    this.o = o;
    this.now = o.now || (() => Date.now());
    this.id = o.id;
    this.peers = new Map();     // id -> letztes Lebenszeichen
    this.seen = new Map();      // id -> wann zuletzt gehört
    this.S = null;
    this.off = 0;
    this.born = this.now();
    this.me = { v: VERSION, id: o.id, t: 0, r: o.tv ? 'tv' : 'p', n: cleanName(o.name), f: o.fig | 0, j: this.born, w: 0, g: 0, x: 0, q: [] };
    this.cmdN = 0;
    this.lastBeat = 0;
    this.again = [];
    this.deck = [];
    this.kicked = false;
    if (o.host) this.open(o.saved);
    else this.saved = o.saved || null;
    o.net.onPeer = (id, obj) => this.hear(id, obj);
    o.net.onGone = (id) => this.gone(id);
    this.beat();
  }

  open(saved) {
    const s = saved && saved.pl ? { ...saved, e: saved.e + 1 } : {
      e: 1, n: 0, b: this.o.tv ? '' : this.id, set: cleanSettings(this.o.set || DEFAULTS), ph: 'lobby', gid: newId(4), r: -1, q: [], at: 0, dl: 0, nx: 0, pl: [], gs: [], ak: {}, x: [],
    };
    s.by = this.id;
    if (saved && saved.t) { const d = this.now() - saved.t; for (const k of ['at', 'dl', 'nx']) if (s[k]) s[k] += Math.max(0, d); }
    this.S = s;
    this.off = 0;
    this.tick();
  }

  get lead() { return !!this.S && this.S.by === this.id; }
  get boss() { return !!this.S && (this.S.b === this.id || (this.me.r === 'tv' && !this.S.b)); }
  get idx() { return this.S ? this.S.pl.findIndex((p) => p.i === this.id) : -1; }
  get key() { return this.S ? `${this.S.gid}.${this.S.r}` : ''; }
  // Uhrzeit der Leitung, geschätzt aus ihren Lebenszeichen
  clock() { return this.now() + (this.lead ? 0 : this.off); }

  phase() {
    const S = this.S;
    if (!S) return 'none';
    if (S.ph === 'play') return this.clock() < S.at ? 'ready' : 'guess';
    return S.ph;
  }

  timeLeft() { return this.S && this.S.ph === 'play' && this.S.dl ? Math.max(0, this.S.dl - Math.max(this.clock(), this.S.at)) : null; }

  online(id) { return id === this.id || (this.seen.has(id) && this.now() - this.seen.get(id) < GONE); }

  // ---------- Lebenszeichen ----------
  beat() {
    this.lastBeat = this.now();
    this.me.t = this.lastBeat;
    const m = { ...this.me };
    if (this.lead) m.S = this.S;
    this.o.net.send(m);
  }

  // Wichtiges sofort schicken und zur Sicherheit zweimal wiederholen
  push() { this.beat(); const t = this.now(); this.again = [t + 250, t + 800]; }

  hear(id, m) {
    if (!m || typeof m !== 'object' || id === this.id || this.left) return;
    if (m.v !== VERSION) { this.oldVersion = true; this.o.onChange?.(); return; }
    const isNew = !this.online(id), before = this.peers.get(id);
    if (before && before.t > m.t && before.j === m.j) return; // überholt
    this.peers.set(id, m);
    this.seen.set(id, this.now());
    if (m.S && m.S.by === id) this.adopt(m);
    if (isNew) this.again = [this.now() + 60 + Math.random() * 120, ...this.again.slice(-1)]; // Neue rasch begrüßen
    this.tick();
  }

  gone(id) {
    if (!this.seen.has(id)) return;
    this.seen.set(id, -1e15);
    this.tick();
    this.o.onChange?.();
  }

  adopt(m) {
    const A = m.S, B = this.S;
    const better = !B || A.e > B.e || (A.e === B.e && (A.by === B.by ? A.n >= B.n : A.by < B.by));
    if (!better) return;
    if (!B || B.by !== A.by) this.off = m.t - this.now();
    else this.off = Math.max(this.off, m.t - this.now());
    const news = !B || B.by !== A.by || B.n !== A.n;
    this.S = A;
    if (A.x && A.x.includes(this.id) && !this.kicked) { this.kicked = true; }
    if (this.me.q.length) { const n = A.ak?.[this.id] || 0; this.me.q = this.me.q.filter((c) => c[0] > n); }
    const p = A.pl.find((q) => q.i === this.id);
    if (p && p.f !== this.me.f && !this.wantFig) this.me.f = p.f;
    if (p && p.f === this.me.f) this.wantFig = false;
    if (news) this.o.onChange?.();
  }

  // ---------- Eigene Aktionen ----------
  setMe(p) {
    if ('name' in p) this.me.n = cleanName(p.name);
    if ('fig' in p && p.fig !== this.me.f) { this.me.f = p.fig; this.wantFig = true; }
    if ('away' in p) this.me.w = p.away ? 1 : 0;
    this.push();
    this.tick();
  }

  // Tipp abgeben: gilt nur einmal pro Runde
  lock(x, y) {
    if (this.phase() !== 'guess' || this.myGuess()) return false;
    this.me.g = [this.key, Math.round(x), Math.round(y), Math.max(0, Math.round(this.clock() - this.S.at))];
    this.push();
    this.tick();
    this.o.onChange?.();
    return true;
  }

  myGuess() {
    const S = this.S, i = this.idx;
    if (!S || i < 0) return null;
    if (this.me.g && this.me.g[0] === this.key) return this.me.g.slice(1);
    return S.gs[S.r]?.[i] || null;
  }

  ask(type, data) {
    // Wünsche bleiben in der Liste, bis die Leitung sie bestätigt hat
    this.me.q = [...this.me.q.slice(-7), [++this.cmdN + this.born, type, data ?? null]];
    this.push();
    this.tick();
  }

  // Seite wurde während des Rätselns verlassen
  leftPage() { if (this.phase() === 'guess' && !this.myGuess()) { this.me.x = this.key; } }

  leave() { this.left = true; this.o.net.leave(); }

  // ---------- Takt ----------
  tick() {
    if (this.busy || this.left) return;
    this.busy = true;
    try {
      const t = this.now(), gap = t - (this.lastTick ?? t);
      // War das Gerät eingeschlafen oder ist die eigene Leitung tot, sagt Stille nichts über
      // die anderen: Für sie bleibt die Zeit stehen, sonst gälten plötzlich alle als weg.
      if (gap > 1500 || this.o.net.state === 'weg') for (const [id, s] of this.seen) if (t - gap - s < GONE) this.seen.set(id, s + gap);
      this.lastTick = t;
      const up = this.o.net.state === 'da';
      if (up && !this.wasUp) this.push(); // (wieder) verbunden: gleich melden, statt auf den nächsten Takt zu warten
      this.wasUp = up;
      if (!this.S) this.maybeOpen(t);
      else if (this.lead) this.run(t);
      else this.maybeTakeOver(t);
      if (t - this.lastBeat >= BEAT) this.beat();
      else if (this.again.length && t >= this.again[0]) { this.again.shift(); this.beat(); }
    } finally { this.busy = false; }
  }

  // Nach einem Neuladen der Leitung ist sonst niemand mehr da: eigenen Stand fortsetzen
  maybeOpen(t) {
    if (this.saved && this.o.net.ready && t - this.o.net.ready > 3000 && ![...this.seen.keys()].some((id) => this.online(id))) { this.o.host = true; const s = this.saved; this.saved = null; this.busy = false; this.open(s); this.o.onChange?.(); }
  }

  fit(id) { return id === this.id ? !this.me.w : this.online(id) && !this.peers.get(id)?.w; }

  maybeTakeOver() {
    const S = this.S;
    if (this.fit(S.by) || !this.o.net.ready) return;
    const hard = !this.online(S.by);
    const order = [...S.pl.filter((p) => !p.b).map((p) => p.i), ...[...this.peers.values()].sort((a, b) => a.j - b.j || (a.id < b.id ? -1 : 1)).map((p) => p.id), this.id];
    const next = order.find((id) => id !== S.by && this.fit(id));
    if (next === this.id || (hard && !next)) {
      const d = -this.off; // Zeiten in die eigene Uhr umrechnen
      const N = JSON.parse(JSON.stringify(S));
      for (const k of ['at', 'dl', 'nx']) if (N[k]) N[k] += d;
      N.e++; N.by = this.id; N.n++;
      this.S = N; this.off = 0; this.deck = [];
      this.change();
    }
  }

  change() { this.S.n++; this.push(); this.o.onSave?.({ ...this.S, t: this.now() }); this.o.onChange?.(); }

  // ---------- Leitung ----------
  run(t) {
    const S = this.S;
    let ch = this.syncPlayers(t);
    for (const m of [this.me, ...this.peers.values()]) {
      if (!Array.isArray(m.q) || !(m.id === this.id || this.online(m.id))) continue;
      for (const [n, type, data] of m.q) {
        if ((S.ak[m.id] || 0) >= n) continue;
        S.ak[m.id] = n;
        if (m.id === S.b || (m.r === 'tv' && (!S.b || m.id === this.id))) this.command(type, data, t);
        ch = true;
      }
    }
    if (this.me.q.length) this.me.q = [];
    if (S.ph === 'play') ch = this.runRound(t) || ch;
    else if (S.ph === 'show' && S.nx && t >= S.nx) { this.next(t); ch = true; }
    if (ch) this.change();
  }

  syncPlayers(t) {
    const S = this.S;
    let ch = false;
    const all = [this.me, ...this.peers.values()].filter((m) => m.r === 'p' && !S.x.includes(m.id)).sort((a, b) => a.j - b.j);
    for (const m of all) {
      const on = this.online(m.id) ? 1 : 0;
      let p = S.pl.find((q) => q.i === m.id);
      if (!p) {
        if (!on || !m.n) continue;
        if (S.pl.length >= MAX_PLAYERS) {
          const old = S.pl.findIndex((q) => q.b && S.ph === 'lobby');
          if (old < 0) continue;
          S.pl.splice(old, 1); // im Warteraum macht der Computer Platz
        }
        p = { i: m.id, n: m.n, f: this.freeFig(m.f), o: 1, w: m.w, j: Math.max(0, S.r) };
        S.pl.push(p); ch = true;
        if (!S.b) S.b = m.id;
        continue;
      }
      const want = m.id === this.id ? (this.wantFig = false, m.f) : m.f;
      if (want !== p.f && !S.pl.some((q) => q !== p && q.f === want) && want >= 0 && want < FIG_COUNT) { p.f = want; ch = true; }
      if (m.id === this.id && p.f !== m.f) this.me.f = p.f;
      if (m.n && m.n !== p.n) { p.n = m.n; ch = true; }
      if (p.o !== on) { p.o = on; p.since = t; ch = true; }
      if (p.w !== (m.w ? 1 : 0)) { p.w = m.w ? 1 : 0; ch = true; }
      if (S.ph === 'play' && m.x === this.key && p.c !== S.r) { p.c = S.r; ch = true; }
    }
    // Im Warteraum verschwinden Leute, die länger weg sind
    if (S.ph === 'lobby') {
      const keep = S.pl.filter((p) => p.b || p.o || t - (p.since || t) < 15000);
      if (keep.length !== S.pl.length) { S.pl = keep; ch = true; }
    }
    // Spielleitung weg: weitergeben
    const b = S.pl.find((p) => p.i === S.b);
    if (S.b && (!b || (!b.o && t - (b.since || t) > BOSS_GONE))) {
      const n = S.pl.find((p) => p.o && !p.b);
      if (n) { S.b = n.i; ch = true; } else if (!b) { S.b = ''; ch = true; }
    }
    return ch;
  }

  freeFig(want) {
    const used = new Set(this.S.pl.map((p) => p.f));
    if (want >= 0 && want < FIG_COUNT && !used.has(want)) return want;
    for (let k = 0; k < FIG_COUNT; k++) { const f = (Math.max(0, want | 0) + k) % FIG_COUNT; if (!used.has(f)) return f; }
    return 0;
  }

  command(type, data, t) {
    const S = this.S, lobby = S.ph === 'lobby' || S.ph === 'end';
    if (type === 'set' && lobby) S.set = cleanSettings({ ...S.set, ...data });
    else if (type === 'start' && lobby) this.start(t);
    else if (type === 'next' && S.ph === 'show' && data === this.key) this.next(t);
    else if (type === 'go' && S.ph === 'play' && data === this.key && t < S.at && this.alone) this.begin(t);
    else if (type === 'rush' && data === this.key && this.canRush(t)) S.dl = t + RUSH;
    else if (type === 'lobby') this.toLobby();
    else if (type === 'boss' && S.pl.some((p) => p.i === data && !p.b)) S.b = data;
    else if (type === 'kick' && data !== S.b) { const p = S.pl.find((q) => q.i === data); if (p && lobby) { S.pl = S.pl.filter((q) => q !== p); if (!p.b) S.x = [...S.x.slice(-9), data]; } }
    else if (type === 'bot' && lobby && S.pl.length < MAX_PLAYERS) this.addBot(data);
  }

  addBot(skill) {
    const S = this.S, f = this.freeFig(Math.floor(Math.random() * FIG_COUNT));
    S.pl.push({ i: `bot-${newId(4)}`, n: '', f, o: 1, w: 0, j: 0, b: Math.min(3, Math.max(1, skill | 0 || 2)) });
  }

  toLobby() { const S = this.S; S.ph = 'lobby'; S.r = -1; S.q = []; S.gs = []; S.at = S.dl = S.nx = 0; for (const p of S.pl) { p.j = 0; delete p.c; } }

  start(t) {
    const S = this.S, c = this.o.country(S.set.c);
    if (!c) { this.pendingStart = true; return; }
    this.pendingStart = false;
    const people = S.pl.filter((p) => p.o || p.b);
    if (!people.length) return;
    S.pl = people;
    this.toLobby();
    S.gid = newId(4);
    this.deck = buildDeck(c, S.set, Math.random, new Set(this.o.recent?.get(c.id) || []));
    this.o.recent?.add(c.id, this.deck.map((q) => q[0] + q[1]));
    this.round(0, t);
  }

  round(r, t) {
    const S = this.S, c = this.o.country(S.set.c);
    if (!this.deck[r] && c) { // nach einer Übernahme sind die restlichen Ziele unbekannt
      const used = new Set(S.q.map((q) => q[0] + q[1])), fresh = buildDeck(c, S.set, Math.random, used).filter((q) => !used.has(q[0] + q[1]));
      this.deck[r] = fresh[0] || ['s', 0];
    }
    S.ph = 'play'; S.r = r; S.q = [...S.q.slice(0, r), this.deck[r]];
    S.gs = [...S.gs.slice(0, r), S.pl.map(() => 0)];
    this.begin(t + this.pause[r ? 'then' : 'first']);
    for (const p of S.pl) delete p.c;
    this.bots = null;
  }

  get pause() { return PAUSES[this.S.set.pa] || PAUSES[0]; }

  // Nur ein Mensch im Spiel (Computer zählen nicht): Dann wartet niemand auf jemanden
  get alone() { return this.S.pl.filter((p) => !p.b && p.o).length < 2; }

  // Darf die Spielleitung jetzt drängen? Die ersten fünf Sekunden gehören allen, und kurz vor Schluss lohnt es nicht mehr
  canRush(t = this.clock()) { const { S } = this; return S.ph === 'play' && t > S.at + RUSH && (!S.dl || S.dl - t > RUSH + 1500); }

  // Ab hier läuft die Bedenkzeit
  begin(at) { const S = this.S; S.at = at; S.dl = S.set.t ? at + S.set.t * 1000 : 0; S.nx = 0; }

  next(t) {
    const S = this.S;
    if (S.r + 1 >= S.set.n) { S.ph = 'end'; S.nx = 0; } else this.round(S.r + 1, t);
  }

  reveal(t) { const S = this.S; S.ph = 'show'; S.at = t + 350; S.nx = this.alone ? 0 : t + this.pause.next; }

  runRound(t) {
    const S = this.S, key = this.key;
    let ch = false;
    const row = S.gs[S.r];
    while (row.length < S.pl.length) { row.push(0); ch = true; }
    for (const m of [this.me, ...this.peers.values()]) {
      const i = S.pl.findIndex((p) => p.i === m.id);
      if (i < 0 || row[i] || !m.g || m.g[0] !== key || !m.g.slice(1).every(Number.isFinite)) continue;
      row[i] = [Math.round(m.g[1]), Math.round(m.g[2]), Math.max(0, Math.min(3.6e6, Math.round(m.g[3])))];
      ch = true;
    }
    if (t < S.at) return ch;
    const humans = S.pl.map((p, i) => [p, i]).filter(([p]) => !p.b && p.o);
    const waiting = humans.some(([, i]) => !row[i]);
    if (S.pl.some((p, i) => p.b && !row[i])) {
      const c = this.o.country(S.set.c);
      if (c) {
        this.bots ||= Object.fromEntries(S.pl.filter((p) => p.b).map((p) => [p.i, botGuess(c, S.q[S.r], [0, 0.15, 0.5, 0.85][p.b], S.set.t, seeded(key + p.i))]));
        S.pl.forEach((p, i) => { if (p.b && !row[i] && this.bots[p.i] && (!waiting || t >= S.at + this.bots[p.i][2])) { row[i] = this.bots[p.i]; ch = true; } });
      }
    }
    if ((humans.length && !waiting) || (S.dl && t > S.dl + GRACE)) { this.reveal(t); ch = true; }
    return ch;
  }
}
