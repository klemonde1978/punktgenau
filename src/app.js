// Bühne und Rahmen: Karte, Himmel, Bildschirme, Profil, Raum auf und zu
import { MapView } from './map.js';
import { Sky, CLASSIC } from './sky.js';
import { loadCountry, inPolys } from './geo.js';
import { store } from './store.js';
import { cleanSettings, DEFAULTS } from './game.js';
import { Room, newId, newCode, cleanName } from './room.js';
import { connect, inClaude } from './net/index.js';
import { Home } from './ui/home.js';
import { Table } from './ui/table.js';
import { toast } from './ui/dom.js';
import { confetti } from './ui/confetti.js';

const $ = (s) => document.querySelector(s);

export class App {
  constructor() {
    this.ui = $('#ui');
    this.map = new MapView($('#stage'), {
      sky: () => this.sky?.mood?.a,
      onPick: (...a) => this.screen?.onPick?.(...a),
      onCarry: (v) => this.screen?.onCarry?.(v),
      onDrop: () => this.screen?.onDrop?.(),
      onView: (z) => this.screen?.onView?.(z),
      onTap: () => this.screen?.onTap?.(),
      onResize: () => this.screen?.onResize?.(),
    });
    this.sky = new Sky($('#sky'), this.map);
    this.sky.set(CLASSIC);
    this.lands = new Map();
    this.prof = { name: '', fig: Math.floor(Math.random() * 12), ...store.get('prof', {}) };
    this.set = cleanSettings(store.get('set', DEFAULTS));
    const re = () => { this.size(); this.layout(0); };
    window.addEventListener('resize', re);
    window.visualViewport?.addEventListener('resize', re);
    document.fonts?.ready.then(re);
    document.addEventListener('visibilitychange', () => this.screen?.onVisible?.(!document.hidden));
    window.addEventListener('pagehide', () => this.screen?.onHide?.());
    window.addEventListener('keydown', (e) => this.screen?.onKey?.(e, true));
    window.addEventListener('keyup', (e) => this.screen?.onKey?.(e, false));
    // iPhone: Zwei Finger zoomen die Karte, nicht die ganze Seite
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    this.size();
  }

  size() {
    const W = innerWidth, H = innerHeight, c = document.documentElement.classList;
    this.wide = W > H * 1.08;
    c.toggle('wide', this.wide); c.toggle('short', this.wide && H < 520); c.toggle('low', !this.wide && H < 640);
  }

  saveProf(p) { Object.assign(this.prof, p); this.prof.name = cleanName(this.prof.name); store.set('prof', this.prof); }

  // Karte laden und auf die Bühne stellen
  async land(id) {
    const c = await this.load(id);
    this.map.setCountry(c, this.base);
    this.layout(0);
    return c;
  }

  async load(id) {
    if (!this.lands.has(id)) {
      const c = await loadCountry(id, this.base || '');
      this.lands.set(id, c);
    }
    return this.lands.get(id);
  }

  show(screen) {
    this.screen?.destroy?.();
    this.screen = screen;
    this.ui.replaceChildren(screen.el);
    screen.mounted?.();
    this.layout(0);
  }

  home(code = '') { document.documentElement.classList.remove('tv'); this.sky.set(CLASSIC); this.show(new Home(this, code)); }

  // Karte so groß wie möglich zeigen, ohne dass Bedienelemente das Land verdecken.
  // data-fit="hochformat|querformat": b/t/l/r dockt an, float darf in freie Ecken ragen
  layout(ms = 450) {
    const map = this.map, c = map.c;
    if (!c) return;
    const W = innerWidth, H = innerHeight, m = Math.max(12, Math.min(W, H) * 0.032), hard = { t: m, r: m, b: m, l: m }, floats = [];
    for (const el of this.ui.querySelectorAll('[data-fit]')) {
      const r = rectOf(el), how = el.dataset.fit.split('|')[this.wide ? 1 : 0];
      if (!r.w || !r.h || !how) continue;
      if (how === 'b') hard.b = Math.max(hard.b, H - r.y + m * 0.6);
      else if (how === 't') hard.t = Math.max(hard.t, r.y + r.h + m * 0.6);
      else if (how === 'r') hard.r = Math.max(hard.r, W - r.x + m);
      else if (how === 'l') hard.l = Math.max(hard.l, r.x + r.w + m);
      else floats.push(r);
    }
    // Unter den runden Knöpfen in der Ecke soll kein Männchen verschwinden
    if (this.wide) for (const el of this.ui.querySelectorAll('.corner')) { const r = rectOf(el); if (r.w) floats.push({ ...r, h: r.h + map.figH() * 0.8 }); }
    let best = hard;
    map.obstacles = floats;
    if (floats.length) {
      const steps = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1], opt = [];
      const maxL = Math.max(0, ...floats.filter((r) => r.x + r.w / 2 < W / 2).map((r) => r.x + r.w + m));
      const maxT = Math.max(0, ...floats.filter((r) => r.y + r.h / 2 < H / 2).map((r) => r.y + r.h + m * 0.6));
      const maxB = Math.max(0, ...floats.filter((r) => r.y + r.h / 2 >= H / 2).map((r) => H - r.y + m * 0.6));
      for (const l of steps) for (const t of steps) for (const b of steps) {
        const i = { l: Math.max(hard.l, maxL * l), t: Math.max(hard.t, maxT * t), b: Math.max(hard.b, maxB * b), r: hard.r };
        const w = W - i.l - i.r, hh = H - i.t - i.b;
        // Möglichst groß, aber nicht ganz am oberen oder unteren Rand klebend
        if (w > 80 && hh > 80) opt.push([Math.min(w / c.w, hh / c.h), i, 1 - 0.6 * Math.abs(i.t - i.b) / H]);
      }
      opt.sort((a, b) => b[0] * b[2] - a[0] * a[2]);
      best = null;
      for (const [k, i] of opt) if (free(c, k, i, floats, W, H, m * 0.7)) { best = i; break; }
      best ||= { ...hard, l: Math.min(maxL, W * 0.6) };
    }
    map.setInsets(best, ms);
  }

  // ---------- Räume ----------
  settings() { return this.set; }

  saveSettings(s) { this.set = cleanSettings(s); store.set('set', this.set); }

  get recent() {
    return {
      get: (c) => store.get(`recent:${c}`, []),
      add: (c, keys) => store.set(`recent:${c}`, [...store.get(`recent:${c}`, []), ...keys].slice(-160)),
    };
  }

  // kind: 'host' eröffnet, 'join' kommt dazu, 'solo' ohne Netz
  async enter(kind, { code = newCode(), tv = false, bots = 0, saved = null, me = this.prof } = {}) {
    const id = store.tab('id') || newId();
    store.setTab('id', id);
    const set = this.settings();
    try { await this.load(kind === 'join' ? 'at' : set.c); } catch { toast('Die Karte lädt nicht. Bitte Verbindung prüfen.'); return; }
    const net = connect(kind === 'solo' ? 'solo' : 'online', { code, id });
    const keep = (S) => store.setTab('room', { code, kind, tv, S, me: { name: me.name, fig: me.fig } });
    const room = new Room({
      id, net, tv, host: kind !== 'join' && !saved, saved, set, name: tv ? '' : me.name, fig: me.fig,
      country: (cid) => { const c = this.lands.get(cid); if (!c) this.load(cid).catch(() => {}); return c || null; },
      recent: this.recent,
      onSave: keep,
      onChange: () => this.table?.sync(),
    });
    keep(room.lead ? { ...room.S, t: Date.now() } : null);
    this.table = new Table(this, room, { code, kind, tv, net, bots });
    document.documentElement.classList.toggle('tv', tv);
    this.show(this.table);
    if (kind !== 'solo') this.address(`#${code}`);
    this.wakeLock(true);
  }

  exit(to) {
    this.table?.room.leave();
    this.table = null;
    store.setTab('room', undefined);
    this.address(location.pathname + location.search);
    this.wakeLock(false);
    this.home(to);
  }

  confetti(n) { if (!this.map.reduced) confetti(n); }

  address(to) { try { history.replaceState(null, '', to); } catch { /* eingebettet: dann bleibt die Adresse, wie sie ist */ } }

  // Link zum Spiel oder in einen Raum. In der Vorschau bei Claude gibt es keinen, der bei anderen aufgeht.
  link(code = '') { return inClaude() ? '' : `${location.origin}${location.pathname}${code ? `#${code}` : ''}`; }

  async wakeLock(on) {
    this.wantLock = on;
    try {
      if (on && !document.hidden && navigator.wakeLock) { this.lock = await navigator.wakeLock.request('screen'); if (!this.wantLock) this.lock.release(); } else if (!on) { await this.lock?.release(); this.lock = null; }
    } catch { /* nicht erlaubt: dann bleibt es bei der normalen Sperrzeit */ }
  }
}

function rectOf(el) {
  let x = 0, y = 0;
  for (let e = el; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight };
}

function rough(c) {
  if (c.rough) return c.rough;
  const min = c.w / 90;
  c.rough = c.outline.map((p) => { const o = []; let q = null; for (const v of p[0]) if (!q || Math.hypot(v[0] - q[0], v[1] - q[1]) > min) { o.push(v); q = v; } return [o]; }).filter((p) => p[0].length > 3);
  return c.rough;
}

function free(c, k, i, floats, W, H, pad) {
  const ox = i.l + (W - i.l - i.r) / 2 - (c.w / 2) * k, oy = i.t + (H - i.t - i.b) / 2 - (c.h / 2) * k, polys = rough(c);
  for (const r of floats) {
    const x0 = r.x - pad, y0 = r.y - pad, w = r.w + 2 * pad, h = r.h + 2 * pad, nx = Math.max(2, Math.ceil(w / 30)), ny = Math.max(2, Math.ceil(h / 26));
    if (x0 > ox + c.w * k || x0 + w < ox || y0 > oy + c.h * k || y0 + h < oy) continue;
    for (let a = 0; a <= nx; a++) for (let b = 0; b <= ny; b++) if (inPolys((x0 + (w * a) / nx - ox) / k, (y0 + (h * b) / ny - oy) / k, polys)) return false;
  }
  return true;
}
