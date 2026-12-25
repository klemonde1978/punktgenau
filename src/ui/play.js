// Eine Runde: Schild fällt, alle setzen ihr Männchen, dann die Auflösung
import { h, btn, iconBtn, icon, say } from './dom.js';
import { sign, fitSign, head, colorOf, pinHtml, targetHtml, wordmark } from './parts.js';
import { sound } from '../sound.js';
import { scoreRound, standings, item, measure, centerOf, radiusKm, fmtKm, fmtInt, bullKm, PAUSES } from '../game.js';
import { comment, grade, fact, kindName, listOf, KIND } from '../text.js';
import { pathOf, EASE } from '../map.js';
import { openMenu } from './menu.js';

const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* kein Vibrieren */ } };

export class Play {
  constructor(t) {
    this.t = t; this.map = t.app.map; this.room = t.room;
    this.guess = null; this.stage = ''; this.key = ''; this.shown = new Set(); this.timers = [];
    this.sunNo = h('b'); this.sun = h('div.sun', { html: '<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="disc" cx="50" cy="50" r="39"/><g class="craters"><circle cx="36" cy="40" r="6"/><circle cx="62" cy="58" r="8.500"/><circle cx="58" cy="32" r="3.500"/></g><circle class="ringbg" cx="50" cy="50" r="45"/><circle class="ring" cx="50" cy="50" r="45" pathLength="100" stroke-dasharray="100 100" transform="rotate(-90 50 50)"/></svg>' }, this.sunNo);
    this.ring = this.sun.querySelector('.ring');
    this.stops = h('div.stops');
    this.day = h('div.day', { role: 'img' }, h('div', { html: '<svg class="arc" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="M13 34Q50 -14 87 34" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2.500" stroke-dasharray=".5 6" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>' }), this.stops, this.sun);
    this.board = h('div.board');
    this.title = h('div.title', { 'aria-hidden': 'true' });
    this.crew = h('div.crew');
    this.act = h('div.act');
    this.zoomBtn = iconBtn('whole', 'Ganze Karte zeigen', () => this.map.resetView(300), 'zoomout');
    this.zoomBtn.hidden = true;
    this.bottom = h('footer.bottom', { 'data-fit': 'b|float' }, this.crew, this.act);
    this.panel = h('aside.panel', { hidden: true });
    this.el = h(`div.play${t.watching ? '.watch' : ''}`,
      this.top = h('header.top', { 'data-fit': 't|float' }, t.tv ? wordmark('small') : null, this.day, this.board),
      h('div.corner', this.zoomBtn, iconBtn('door', 'Menü', () => openMenu(t))),
      this.title, this.bottom, this.panel);
    this.keys = new Set();
    this.walk = null;
  }

  destroy() { this.gone = true; this.clear(); cancelAnimationFrame(this.walkRaf); this.map.canPick = false; this.map.host.classList.remove('pick'); this.map.links = []; this.map.hideLoupe(); }
  clear() { this.timers.forEach(clearTimeout); this.timers = []; }
  later(ms, fn) { if (ms <= 0) fn(); else this.timers.push(setTimeout(() => { if (!this.gone) fn(); }, ms)); }

  get c() { return this.t.land; }
  get S() { return this.t.S; }
  get q() { return this.S.q[this.S.r]; }

  sync(S) {
    const { room } = this, ph = room.phase();
    if (room.key !== this.key) { this.key = room.key; this.newRound(S); }
    if (ph === 'guess' && this.stage === 'ready') this.startGuess(S);
    if (ph === 'show' && this.stage !== 'show') this.startShow(S);
    if (this.stage === 'guess') this.guessing(S);
    if (this.stage === 'show') this.panelFoot(S);
    this.drawCrew(S);
  }

  // ---------- Rundenbeginn ----------
  newRound(S) {
    this.clear();
    const { map, room, c, t } = this, set = S.set;
    this.stage = 'ready'; this.guess = null; this.locked = false; this.shown = new Set(); this.lastSec = null;
    this.el.dataset.stage = 'ready';
    t.app.sky.set(set.n > 1 ? S.r / (set.n - 1) : 0.25);
    map.canPick = false; map.links = []; map.guess = null; map.hideLoupe();
    map.tween('a:target', map.alpha.target, 0, 250, (v) => { map.alpha.target = v; });
    map.setPins([]);
    map.setLayers({ states: set.st, districts: set.di, water: set.wa, relief: set.re }, 700);
    this.panel.hidden = true; this.bottom.hidden = false;
    this.nextBtn = null;
    this.buildDay(S);
    const k = KIND[this.q[0]], hint = set.k.length > 1 ? `Gesucht wird: ${kindName(c, this.q[0])}` : '', alone = room.alone && room.boss;
    this.title.replaceChildren(h('b', `Runde ${S.r + 1}`), h('span', S.r + 1 === S.set.n ? 'Die letzte!' : `von ${S.set.n}`));
    this.title.style.setProperty('--lead', `${Math.max(500, S.at - room.clock())}ms`);
    this.title.classList.remove('on'); void this.title.offsetWidth; this.title.classList.add('on');
    // Allein wartet niemand mit: Da darf man den Countdown überspringen
    this.board.replaceChildren(alone && hint ? h('span.ask', hint) : '');
    this.act.replaceChildren(alone ? btn('soft', 'Sofort los', () => room.ask('go', room.key)) : h('p.waitline', hint || 'Gleich geht’s los'));
    map.resetView(600);
    t.app.layout();
    say(`Runde ${S.r + 1} von ${S.set.n}. ${k.ask} …`);
    if (S.r === 0) t.hear('whoosh');
  }

  buildDay(S) {
    const n = S.set.n, pos = (i) => { const u = n > 1 ? i / (n - 1) : 0.5; return [13 + 74 * u, (34 - 96 * u * (1 - u)) * 2.5]; };
    const order = S.pl.map((p) => p.i);
    this.stops.replaceChildren(...Array.from({ length: n }, (_, i) => {
      const [x, y] = pos(i), at = { style: { left: `${x}%`, top: `${y}%` } };
      if (i >= S.r) return h('i', at);
      const g = Object.fromEntries(order.map((id, j) => [id, S.gs[i]?.[j]])), w = scoreRound(this.c, S.set, S.q[i], g).find((r) => r.win);
      return h('i.done', at, w ? head(S.pl.find((p) => p.i === w.id).f) : null);
    }));
    const [x, y] = pos(S.r);
    this.sun.style.left = `${x}%`; this.sun.style.top = `${y}%`;
    this.day.setAttribute('aria-label', `Runde ${S.r + 1} von ${n}`);
  }

  // ---------- Raten ----------
  startGuess(S) {
    const { map, room, t, c } = this;
    this.stage = 'guess'; this.el.dataset.stage = 'guess';
    this.title.classList.remove('on');
    const mine = room.myGuess(), fresh = room.clock() - S.at < 1500;
    this.sign = sign(c, this.q, { hint: !!S.set.hi });
    this.ask = h('span.ask', KIND[this.q[0]].ask);
    this.board.replaceChildren(this.ask, this.sign);
    fitSign(this.sign);
    if (fresh) t.hear('go', true);
    say(`${KIND[this.q[0]].ask} ${item(c, this.q).n}?`);
    if (!t.watching) {
      if (mine) { this.guess = mine.slice(0, 2); this.locked = true; }
      this.pad = S.set.ct === 'pad';
      map.guess = this.guess;
      map.canPick = !this.locked && !this.pad;
      map.host.classList.toggle('pick', map.canPick);
      if (this.pad && !this.locked) { this.guess = [...map.spots(1)[0]]; map.guess = this.guess; }
    }
    this.dl = S.dl;
    this.drawAct();
    this.drawPins('enter');
    t.app.layout();
  }

  guessing(S) {
    if (S.dl !== this.dl) { this.dl = S.dl; this.rushed(); }
    if (!this.t.watching && this.room.myGuess() && !this.locked) { this.locked = true; this.map.canPick = false; this.guess = this.room.myGuess().slice(0, 2); this.drawAct(); }
    this.drawPins();
  }

  drawAct() {
    const { t } = this;
    this.rush = null;
    if (t.watching) { this.act.replaceChildren(h('p.waitline', t.tv ? '' : 'Du schaust zu.')); return; }
    if (this.locked) { this.go = null; this.act.replaceChildren(this.waitText = h('p.waitline')); this.drawWait(); return; }
    this.go = btn('primary', this.pad ? 'Halt!' : 'Hier ist es!', () => this.lock());
    if (this.pad) {
      const dir = (d, dx, dy) => { const b = h(`button.dir.${d}`, { type: 'button', 'aria-label': { up: 'hoch', down: 'runter', left: 'links', right: 'rechts' }[d] }, icon(d)); const on = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* egal */ } this.steer(dx, dy, true); b.classList.add('on'); }, off = () => { this.steer(dx, dy, false); b.classList.remove('on'); }; b.addEventListener('pointerdown', on); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, off); return b; };
      this.act.replaceChildren(h('div.padrow', h('div.pad', dir('up', 0, -1), dir('left', -1, 0), dir('right', 1, 0), dir('down', 0, 1)), this.go));
    } else this.act.replaceChildren(this.go);
    this.drawGo();
  }

  drawGo() {
    if (!this.go) return;
    this.go.disabled = !this.guess;
    this.go.lastChild.textContent = this.guess ? (this.pad ? 'Halt!' : 'Hier ist es!') : 'Tippe auf die Karte';
  }

  drawWait() {
    if (!this.waitText) return;
    const S = this.S, left = S.pl.filter((p, i) => p.o && !S.gs[S.r]?.[i] && p.i !== this.room.id).map((p) => this.t.name(p));
    this.waitText.textContent = !left.length ? 'Alle haben getippt!' : left.length > 3 ? `Getippt! Noch ${left.length} überlegen.` : `Getippt! ${left.join(', ')} ${left.length > 1 ? 'überlegen' : 'überlegt'} noch.`;
  }

  // Wer das Spiel leitet und schon getippt hat, darf die anderen antreiben
  drawRush() {
    const { S, room, t } = this, row = S.gs[S.r] || [];
    const on = this.locked && !!this.waitText?.isConnected && !t.watching && room.boss && room.canRush() && S.pl.some((p, i) => p.o && !p.b && !row[i] && p.i !== room.id);
    if (on === !!this.rush) return;
    this.rush?.remove();
    this.rush = on ? btn('soft.rush', 'Beeilung!', () => { this.rush.disabled = true; room.ask('rush', room.key); }, null, { title: 'Alle anderen haben noch fünf Sekunden' }) : null;
    if (on) this.waitText.after(this.rush);
  }

  // Die Spielleitung hat gedrängt
  rushed() {
    this.ask.textContent = `Beeilung! ${KIND[this.q[0]].ask}`;
    this.t.hear('hurry', true);
    if (!this.locked && !this.t.watching) buzz([60, 50, 60]);
    say('Beeilung, noch fünf Sekunden.');
  }

  drawCrew(S) {
    const show = this.stage === 'show', row = S.gs[S.r] || [], t = this.t;
    const js = JSON.stringify([S.pl.map((p, i) => [p.i, p.f, p.n, p.o, p.w, p.c === S.r, !!row[i]]), show]);
    if (js === this.crewJs) return;
    this.crewJs = js;
    this.crew.hidden = t.solo && S.pl.length < 2;
    this.crew.classList.toggle('many', S.pl.length > 5);
    this.crew.replaceChildren(...S.pl.map((p, i) => h(`div.mate${row[i] ? '.done' : ''}${p.o ? '' : '.gone'}${p.i === this.room.id ? '.me' : ''}`, { title: t.name(p) }, head(p.f), h('span', p.i === this.room.id ? 'Du' : t.name(p)), row[i] ? icon('check') : p.c === S.r ? icon('eye') : null)));
    this.drawWait();
    t.app.layout();
  }

  // Wer steht wo: ich immer, die anderen erst nach meinem eigenen Tipp
  drawPins(enter = '') {
    const { S, room, map, t } = this, list = [], row = S.gs[S.r] || [];
    if (this.guess && !t.watching) { const f = S.pl[room.idx]?.f ?? room.me.f; list.push({ key: 'ich', x: this.guess[0], y: this.guess[1], html: pinHtml(f), color: colorOf(f), cls: `mine ${this.locked ? 'locked' : ''} ${this.carry ? 'carry' : ''} ${this.walkCls || ''} ${this.fresh ? 'enter' : ''} ${enter}`, hop: this.hop, z: 1, spread: this.locked }); }
    if (this.locked && !t.watching) S.pl.forEach((p, i) => { if (p.i !== room.id && row[i]) { if (!this.shown.has(p.i)) { this.shown.add(p.i); if (this.stage === 'guess' && !enter) t.hear('other'); } list.push({ key: `p${p.i}`, x: row[i][0], y: row[i][1], html: pinHtml(p.f), color: colorOf(p.f), cls: 'enter locked', spread: true }); } });
    map.setPins(list);
  }

  onPick(q, how) {
    if (this.stage !== 'guess' || this.locked) return;
    this.fresh = this.fresh || (!this.guess && !!q);
    this.guess = q; this.hop = how === 'jump'; this.fresh = !!this.fresh && !!q;
    if (how === 'jump') sound.play('tap');
    this.drawPins(); this.hop = false;
    this.drawGo();
  }
  onCarry(v) { if (this.carry !== v) { this.carry = v; this.drawPins(); } }
  onDrop() { this.carry = false; this.fresh = false; if (this.stage === 'guess' && !this.locked) { sound.play('drop'); this.drawPins(); } }
  onView(z) { this.zoomBtn.hidden = !z || this.stage === 'show'; }

  lock(auto) {
    if (this.stage !== 'guess' || this.locked || !this.guess) return;
    if (!this.room.lock(...this.guess)) return;
    this.locked = true; this.carry = false; this.walkCls = ''; this.keys.clear(); this.walk = null;
    this.map.canPick = false; this.map.hideLoupe(); this.map.host.classList.remove('pick');
    if (!auto) { sound.play('lock'); buzz(30); }
    if (this.stage === 'guess') { this.drawAct(); this.drawPins(); this.map.resetView(400); } // allein läuft schon die Auflösung
    say('Dein Tipp ist abgegeben.');
  }

  // ---------- Steuerkreuz und Pfeiltasten ----------
  steer(dx, dy, on) {
    const k = `${dx},${dy}`;
    if (on) this.keys.add(k); else this.keys.delete(k);
    if (this.keys.size && !this.walk && !this.locked && this.stage === 'guess') {
      if (!this.guess) { this.guess = [...this.map.spots(1)[0]]; this.map.guess = this.guess; this.fresh = true; this.drawGo(); }
      this.walk = { t0: performance.now(), last: performance.now() }; this.step();
    }
  }

  step() {
    if (!this.walk || this.gone) return;
    const t = performance.now(), dt = Math.min(60, t - this.walk.last), c = this.c, zoom = this.map.cam.k / this.map.baseK();
    this.walk.last = t;
    let dx = 0, dy = 0;
    for (const k of this.keys) { const [a, b] = k.split(',').map(Number); dx += a; dy += b; }
    if (!this.keys.size || this.locked || this.stage !== 'guess') { this.walk = null; this.walkCls = ''; this.fresh = false; if (!this.locked && this.stage === 'guess') this.drawPins(); return; }
    if (dx || dy) {
      const run = Math.min(1, 0.22 + (t - this.walk.t0) / 900), v = ((Math.max(c.w, c.h) / 5200) * run * dt) / Math.sqrt(zoom) / Math.hypot(dx, dy);
      this.guess = [Math.max(-c.w * 0.05, Math.min(c.w * 1.05, this.guess[0] + dx * v)), Math.max(-c.h * 0.08, Math.min(c.h * 1.08, this.guess[1] + dy * v))];
      this.map.guess = this.guess;
      this.walkCls = `walk${dx < 0 ? ' flip' : ''}`;
      this.drawPins();
    }
    this.walkRaf = requestAnimationFrame(() => this.step());
  }

  onKey(e, down) {
    if (this.stage !== 'guess' || this.locked || this.t.watching) { if (down && !e.repeat && e.key === 'Enter' && this.stage === 'show' && document.activeElement === document.body) { if (this.panel.hidden) this.hurry(); else this.nextBtn?.click(); } return; }
    const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (d) { e.preventDefault(); if (!e.repeat) this.steer(...d, down); }
    if (down && (e.key === 'Enter' || e.key === ' ') && (document.activeElement === document.body || !document.activeElement)) { e.preventDefault(); this.lock(); }
  }

  // ---------- Uhr ----------
  frame() {
    const { room, S } = this;
    if (!S || !this.key) return;
    const ph = room.phase();
    if (ph === 'guess' && this.stage === 'ready') this.sync(S);
    if (this.stage === 'ready') {
      const s = Math.ceil((S.at - room.clock()) / 1000);
      this.setSun(Math.min(3, Math.max(1, s)), 1, false);
      if (s !== this.lastSec && s > 0 && s <= 3) { if (this.lastSec !== null || s < 3) this.t.hear('count', true); this.lastSec = s; }
      return;
    }
    if (this.stage === 'show') this.countNext();
    if (this.stage !== 'guess') return;
    this.drawRush();
    const left = room.timeLeft();
    if (left == null) { this.setSun('', 1, false); return; }
    const s = Math.ceil(left / 1000), max = S.set.t || 5; // ohne Limit gibt es nur das „Beeilung!“
    this.setSun(s, left / 1000 / max, s <= 5);
    if (s !== this.lastSec) {
      if (s <= 5 && s > 0) { this.t.hear(s <= 3 ? 'hurry' : 'tick', !this.locked && !this.t.watching); if (!this.locked && s <= 3) buzz(18); }
      this.lastSec = s;
    }
    if (left <= 0 && !this.locked && !this.t.watching) {
      this.locked = true; this.map.canPick = false; this.map.hideLoupe();
      if (this.guess) { this.locked = false; this.lock(true); } else { this.act.replaceChildren(h('p.waitline', 'Die Zeit ist aus.')); this.go = null; }
      this.t.hear('time');
    }
  }

  setSun(n, frac, hot) {
    const js = `${n}|${frac.toFixed(3)}|${hot}`;
    if (js === this.sunJs) return;
    this.sunJs = js;
    this.sunNo.textContent = n;
    this.ring.setAttribute('stroke-dasharray', `${(frac * 100).toFixed(1)} 100`);
    this.sun.classList.toggle('hot', hot);
  }

  // ---------- Auflösung ----------
  // skip: Die Vorführung überspringen, weil jemand drängt. Wer erst später dazukommt, sieht sie auch nicht
  startShow(S, skip = false) {
    const { map, room, c, t } = this, q = this.q, first = this.stage === '', speed = PAUSES[S.set.pa]?.show || 1;
    const wait = S.at - room.clock(), late = wait < -5000 && !skip, now = late || skip;
    const T = (ms) => (now ? 0 : Math.max(0, wait + ms * speed)), D = (ms) => (late ? 0 : skip ? 250 : ms * (0.4 + 0.6 * speed));
    this.clear();
    if (!skip) this.showAt = performance.now();
    this.stage = 'show'; this.el.dataset.stage = 'show';
    this.title.classList.remove('on');
    this.locked = true; this.carry = false; this.walkCls = '';
    map.canPick = false; map.hideLoupe(); map.host.classList.remove('pick'); map.guess = null;
    if (!this.sign?.isConnected || first) { this.sign = sign(c, q, { hint: false }); this.ask = h('span.ask', KIND[q[0]].ask); this.board.replaceChildren(this.ask, this.sign); fitSign(this.sign); }
    this.setSun('', 1, false);
    fitSign(this.sign);
    const ids = S.pl.map((p) => p.i), gs = Object.fromEntries(ids.map((id, i) => [id, S.gs[S.r]?.[i]]));
    this.rows = scoreRound(c, S.set, q, gs);
    const mine = this.rows.find((r) => r.id === room.id), o = item(c, q), [cx, cy] = centerOf(c, q);
    const pins = (win, tgt) => map.setPins([
      ...this.rows.map((r) => { const p = S.pl.find((x) => x.i === r.id), me = r.id === room.id; return { key: me ? 'ich' : `p${r.id}`, x: r.g[0], y: r.g[1], html: pinHtml(p.f, { name: '' }), color: colorOf(p.f), cls: `enter locked${me ? ' mine' : ''}${win && r.win ? ' win' : ''}${win && !r.win && r.km > c.decay * 2 ? ' sad' : ''}`, spread: true, z: 0 }; }),
      ...(tgt ? [{ key: 'ziel', x: cx, y: cy, html: targetHtml(c, q), cls: `target${late ? '' : ' enter'}`, z: q[0] === 'p' || q[0] === 'm' ? -1 : 0 }] : [])]);
    if (!skip) map.resetView(D(500));
    pins(false, false);
    // In voller Länge gibt es an derselben Stelle wie „Hier ist es!“ einen Knopf für Ungeduldige
    const button = !now && speed === 1 && !t.watching;
    if (button) this.act.replaceChildren(btn('soft', 'Überspringen', () => this.hurry()));
    (button ? this.crew : this.bottom).classList.add('fade');
    if (!now && speed === 1) this.later(T(500), () => t.hear('drum'));
    this.later(T(1300), () => {
      const seen = skip && map.target ? map.alpha.target : 0;
      map.target = this.shape(q, o);
      map.alpha.target = seen;
      map.tween('a:target', seen, 1, D(q[0] === 'r' ? 1500 : 650), (v) => { map.alpha.target = v; }, q[0] === 'r' ? EASE.inOut : EASE.back);
      map.setLayers({ states: 1, water: 1, relief: 1, districts: q[0] === 'd' ? 1 : S.set.di }, D(1300));
      pins(false, true);
      t.hear('gong');
      this.sign.querySelector('.sign-sub').textContent = fact(c, q);
      fitSign(this.sign);
    });
    this.later(T(1950), () => {
      map.links = this.rows.filter((r) => r.km > 0).map((r) => ({ x0: r.g[0], y0: r.g[1], x1: r.tx, y1: r.ty, color: colorOf(S.pl.find((p) => p.i === r.id).f), me: r.id === room.id, t: late ? 1 : 0 }));
      if (!late) map.tween('links', 0, 1, D(850), (v) => map.links.forEach((l) => { l.t = v; }), EASE.inOut);
    });
    this.later(T(2700), () => {
      const km = mine?.km;
      if (!t.watching) { const g = grade(c, mine ? km : null, q); sound.play({ bull: 'bull', near: 'good', ok: 'good', so: 'meh', far: 'far', off: 'far', none: 'far' }[g]); if (g === 'bull') { buzz([40, 50, 40, 50, 90]); this.party(); } }
      pins(true, true);
      this.openPanel(S, mine, late);
      // Heranfahren und dabei alle im Bild behalten. Nur wenn in großer Runde einzelne weit weg
      // stehen, zählt die Nahansicht mehr: das Ziel, wer in der Nähe ist, der Sieger und ich
      const zoom = 3.4, view = (rows) => [[cx, cy], ...rows.map((r) => r.g)];
      const all = view(this.rows), near = view(this.rows.filter((r) => r.km < c.decay * 2.2 || r.win || r.id === room.id));
      if (q[0] !== 'r' && q[0] !== 's') map.focus(this.rows.length < 4 || map.fit(all, zoom).k > map.fit(near, zoom).k * 0.6 ? all : near, D(1100), zoom);
      this.zoomBtn.hidden = true;
    });
    if (S.pl.length > 1 && S.r > 0) this.later(late ? 0 : T(2700) + 3700, () => { if (!this.touched) this.tab('sum'); });
  }

  // Gleich zum Ergebnis. Kurz nach dem Tippen gilt das noch nicht, sonst täte es schon ein Doppeltipp
  hurry() { if (this.stage === 'show' && this.panel.hidden && performance.now() - this.showAt > 450) this.startShow(this.S, true); }

  shape(q, o) {
    if (q[0] === 'p') return { x: o.x, y: o.y, radius: radiusKm(o) / this.c.unit };
    if (q[0] === 'm') return null;
    if (q[0] === 'r') { let len = 0; for (const l of o.lines) { let s = 0; for (let i = 1; i < l.length; i++) s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); len = Math.max(len, s); } return { lines: pathOf(o.lines, false), len }; }
    return { area: pathOf(o.polys.flat(), true), water: q[0] === 'l' };
  }

  openPanel(S, mine, still) {
    const { t, c, room, q } = this;
    this.touched = false;
    this.bottom.hidden = true; this.bottom.classList.remove('fade'); this.crew.classList.remove('fade');
    const many = S.pl.length > 1, winners = this.rows.filter((r) => r.win), wn = winners.map((r) => t.nameOf(r.id));
    const top = t.watching
      ? h('div.mine', h('div', h('b.km', winners.length ? fmtKm(winners[0].km) : 'Kein Tipp'), h('p', winners.length ? (wn.length > 1 ? `${listOf(wn)} liegen gleichauf` : `${wn[0]} war am nächsten dran`) : 'Diesmal hat niemand getippt')))
      : h('div.mine', h('div', h('b.km', mine ? (mine.km <= bullKm(c, q) ? 'Punktgenau!' : fmtKm(mine.km)) : 'Kein Tipp'), h('p', comment(c, mine ? mine.km : null, room.key, q))), h('div.pts', h('b', S.set.sc === 'one' ? (mine?.win ? '+1' : '0') : mine ? `+${fmtInt(mine.sum)}` : '0'), h('small', S.set.sc === 'one' ? (mine?.win ? 'Punkt' : 'Punkte') : mine?.bonus ? `mit ${mine.bonus} Tempo` : 'Punkte')));
    this.list = h('ol.ranks.scroll');
    this.tabs = many && S.r > 0 ? h('div.seg.tabs', { role: 'tablist' }, [['now', 'Diese Runde'], ['sum', 'Gesamt']].map(([k, n]) => h('button', { type: 'button', role: 'tab', 'data-k': k, onclick: () => { this.touched = true; this.tab(k); } }, n))) : null;
    this.foot = h('div.panel-foot');
    this.panel.replaceChildren(top, this.tabs || '', many ? this.list : h('p.solosum', `Gesamt: ${fmtInt(standings(c, S.set, S.q, this.byId(S), S.pl.map((p) => p.i), S.r)[0].sum)} Punkte nach ${S.r + 1} von ${S.set.n} Runden`), this.foot);
    this.panel.dataset.fit = 'b|r';
    this.panel.hidden = false;
    this.panel.classList.toggle('still', !!still);
    this.tabNow = ''; this.tab('now');
    this.footJs = ''; this.panelFoot(S);
    t.app.layout(700);
    say(t.watching ? '' : mine ? `${fmtKm(mine.km)} daneben.` : 'Kein Tipp.');
  }

  byId(S) { return S.gs.map((row) => Object.fromEntries(S.pl.map((p, i) => [p.i, row[i]]))); }

  tab(k) {
    if (!this.list || this.tabNow === k || this.panel.hidden) return;
    const { S, t, c, room } = this, old = new Map([...this.list.children].map((li) => [li.dataset.id, li.getBoundingClientRect().top]));
    this.tabNow = k;
    this.tabs?.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.k === k)));
    const ids = S.pl.map((p) => p.i), sum = standings(c, S.set, S.q, this.byId(S), ids, S.r), unit = S.set.sc === 'one';
    const prev = S.r > 0 ? standings(c, S.set, S.q, this.byId(S), ids, S.r - 1) : null;
    const order = k === 'now' ? [...this.rows.map((r) => r.id), ...ids.filter((id) => !this.rows.some((r) => r.id === id))] : sum.map((s) => s.id);
    this.list.replaceChildren(...order.map((id, i) => {
      const p = S.pl.find((x) => x.i === id), r = this.rows.find((x) => x.id === id), s = sum.find((x) => x.id === id), rank = k === 'now' ? (r ? 1 + this.rows.filter((x) => x.km < r.km).length : '') : s.rank;
      const was = prev?.find((x) => x.id === id)?.rank, up = k === 'sum' && was && was !== s.rank ? (was > s.rank ? 'up' : 'down') : '';
      const info = k === 'now' ? (r ? (unit ? '' : `+${fmtInt(r.sum)}`) : p.o ? 'kein Tipp' : 'war weg') : r ? `diesmal ${fmtKm(r.km)}` : 'diesmal kein Tipp', note = h('small', info, p.c === S.r ? h('span.peek', icon('eye'), 'war kurz woanders') : null);
      return h(`li${id === room.id ? '.me' : ''}${k === 'now' && r?.win ? '.win' : ''}`, { 'data-id': id, style: { '--i': i } }, h('span.rank', rank ? `${rank}.` : ''), head(p.f), h('span.nm', h('b', id === room.id ? `${t.name(p)} (du)` : t.name(p)), note), up ? h(`span.move.${up}`, { 'aria-label': up === 'up' ? 'aufgestiegen' : 'abgerutscht' }, icon(up)) : null, h('strong', k === 'now' ? (r ? fmtKm(r.km) : '') : fmtInt(s.sum)));
    }));
    if (old.size && !this.map.reduced) for (const li of this.list.children) { const a = old.get(li.dataset.id); if (a == null) continue; li.style.animation = 'none'; li.animate([{ transform: `translateY(${a - li.getBoundingClientRect().top}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.3,1.1,.4,1)' }); }
    if (k === 'sum') this.t.hear('slide');
  }

  panelFoot(S) {
    if (!this.foot) return;
    const { room, t } = this, last = S.r + 1 >= S.set.n, boss = room.boss, b = S.pl.find((p) => p.i === S.b), js = `${boss}${S.r}${b?.i}${b?.n}`;
    if (js === this.footJs) return;
    this.footJs = js;
    this.nextBtn = boss ? btn('primary', last ? 'Zur Siegerehrung' : 'Nächste Runde', () => { if (this.nextBtn) this.nextBtn.disabled = true; room.ask('next', room.key); }) : null;
    this.nextNo = h('i.secs', { 'aria-hidden': 'true', hidden: true });
    const line = this.nextBtn || h('p.waitline', h('span', b ? `${t.name(b)} macht weiter.` : 'Gleich geht’s weiter.'));
    line.append(this.nextNo);
    this.foot.replaceChildren(line);
  }

  // Die letzten Sekunden, bevor es von selbst weitergeht, stehen am Knopf
  countNext() {
    const { S, room } = this, left = S.nx ? S.nx - room.clock() : Infinity, s = left < 15000 ? Math.max(1, Math.ceil(left / 1000)) : '';
    if (!this.nextNo || this.nextNo.textContent === `${s}`) return;
    this.nextNo.textContent = s;
    this.nextNo.hidden = !s;
  }

  party() { this.t.app.confetti?.(0.5); }
  onTap() { if (this.stage === 'show' && this.map.zoomed()) this.map.resetView(400); }
}
