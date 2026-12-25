// Die Karte: unten ein Canvas für das Land, darüber eines für Ziel und Linien, ganz oben
// eine DOM-Ebene für Männchen und Schilder. Gezeichnet wird nur, was sich geändert hat.
// Merkt die Karte, dass ein Gerät nicht mitkommt, setzt sie Flüge und Gesten aus fertigen
// Bildern zusammen und zeichnet erst scharf nach, wenn alles steht.

const TAU = Math.PI * 2;
export const EASE = {
  out: (t) => 1 - (1 - t) ** 3,
  inOut: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2,
  lin: (t) => t,
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const GROUND = ['cam', 'insets', 'a:states', 'a:districts', 'a:water', 'a:relief']; // Bewegungen, die das Land betreffen

export const DAY_THEME = { land: '#f1f2f8', land2: '#d9dcea', edge: '#8288b4', line: '#262a52', glow: '#ffffff', glowA: 0.95 };

export class MapView {
  constructor(host, opts = {}) {
    this.host = host;
    this.opts = opts;
    [this.canvas, this.top] = [0, 1].map(() => Object.assign(document.createElement('canvas'), { className: 'map-canvas' }));
    this.pinsEl = document.createElement('div');
    this.pinsEl.className = 'pins';
    this.loupeEl = document.createElement('canvas');
    this.loupeEl.className = 'loupe';
    this.loupeEl.hidden = true;
    host.append(this.canvas, this.top, this.pinsEl, this.loupeEl);
    this.ctx = this.canvas.getContext('2d');
    this.topCtx = this.top.getContext('2d');
    this.theme = DAY_THEME;
    this.alpha = { states: 0, districts: 0, water: 0, relief: 0, target: 0 };
    this.alphaTo = { ...this.alpha };
    this.insets = { t: 0, r: 0, b: 0, l: 0 };
    this.insetsTo = this.insets;
    this.cam = { x: 0, y: 0, k: 1 };
    this.camTo = this.cam;
    this.shown = { key: '' };   // was gerade am unteren Canvas zu sehen ist
    this.themeN = 0;
    this.touched = -1e9;        // letzte Geste
    this.slow = false;
    this.paces = [];
    this.anims = new Map();
    this.pins = new Map();
    this.links = [];
    this.target = null;
    this.canPick = false;
    this.guess = null;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.bind();
    this.resize();
  }

  destroy() {
    this.ro.disconnect();
    cancelAnimationFrame(this.raf);
    this.dead = true;
    this.host.replaceChildren();
  }

  // ---------- Daten ----------
  setCountry(c, base = '') {
    if (this.c === c) return;
    this.c = c;
    this.relief = null;
    this.over = null;
    this.sides = new Map();
    const px = (min) => (min ? (l) => thin(l, min) : (l) => l);
    this.lod = [0, 14].map((min) => {
      const f = px(min);
      const area = (polys) => pathOf(polys.flat().map(f), true);
      const lines = (k) => pathOf(c.arcs.filter((_, i) => c.kind[i] === k).map(f), false);
      return {
        land: area(c.outline), border: lines('0'), states: lines('1'), districts: lines('2'),
        lakes: [1, 2, 3].map((lv) => area(c.lakes.filter((l) => l.lv === lv).flatMap((l) => l.polys))),
        rivers: [1, 2, 3].map((lv) => pathOf(c.rivers.filter((r) => r.lv === lv).flatMap((r) => r.lines).map(f), false)),
      };
    });
    this.makeGlow();
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (this.c !== c) return;
      const cv = document.createElement('canvas');
      cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      const g = cv.getContext('2d');
      g.scale(cv.width / c.w, cv.height / c.h);
      g.clip(this.lod[0].land);
      g.drawImage(img, 0, 0, c.w, c.h);
      this.relief = cv;
      this.draw();
    };
    img.src = `${base}data/relief-${c.id}.webp`;
    this.resetView(0);
  }

  makeGlow() {
    const c = this.c, W = 640, k = (W * Math.min(1, c.w / c.h)) / c.w, m = 90, cv = document.createElement('canvas');
    cv.width = W + 2 * m; cv.height = Math.round(c.h * k) + 2 * m;
    const g = cv.getContext('2d');
    g.fillStyle = this.theme.glow;
    g.shadowColor = this.theme.glow;
    const pass = (blur, a) => {
      g.shadowBlur = blur; g.globalAlpha = a;
      g.setTransform(k, 0, 0, k, m, m);
      g.fill(this.lod[1].land);
    };
    pass(88, 0.75); pass(52, 0.8); pass(30, 0.9); pass(14, 1);
    this.glow = { cv, k, m };
  }

  setTheme(t) {
    const glowNew = t.glow !== this.theme.glow;
    this.theme = t;
    this.themeN++;
    if (glowNew && this.c) this.makeGlow();
    this.draw();
  }

  setLayers(l, ms = 500) {
    for (const k of ['states', 'districts', 'water', 'relief']) if (k in l) { this.alphaTo[k] = l[k] ? 1 : 0; this.tween(`a:${k}`, this.alpha[k], this.alphaTo[k], ms, (v) => { this.alpha[k] = v; }); }
  }

  setInsets(i, ms = 450) {
    const from = { ...this.insets };
    if (['t', 'r', 'b', 'l'].every((k) => Math.abs(this.insetsTo[k] - i[k]) < 1) && !(ms === 0)) return;
    this.insetsTo = { ...i };
    if (!ms || this.reduced) { this.anims.delete('insets'); this.insets = { ...i }; if (this.follow) { this.anims.delete('cam'); this.cam = this.fit(this.follow.pts, this.follow.max); } this.draw(true); return; }
    this.tween('insets', 0, 1, ms, (v) => { for (const k of ['t', 'r', 'b', 'l']) this.insets[k] = from[k] + (i[k] - from[k]) * v; }, EASE.inOut);
    if (this.follow) this.fly(this.fit(this.follow.pts, this.follow.max), ms);
  }

  // ---------- Kamera ----------
  resize() {
    const r = this.host.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.vw = r.width; this.vh = r.height;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    for (const cv of [this.canvas, this.top]) { cv.width = Math.round(r.width * this.dpr); cv.height = Math.round(r.height * this.dpr); }
    this.shown = { key: '' };
    this.topKey = '';
    this.A = this.B = this.over = null;
    if (this.c) { if (this.follow) this.cam = this.fit(this.follow.pts, this.follow.max); else this.limit(); }
    this.opts.onResize?.();
    this.draw(true);
  }

  area(i = this.insets) {
    const w = Math.max(60, this.vw - i.l - i.r), h = Math.max(60, this.vh - i.t - i.b);
    return { x: i.l + w / 2, y: i.t + h / 2, w, h };
  }

  baseK(a = this.area()) { return Math.min(a.w / this.c.w, a.h / this.c.h); }

  // Ausschnitt, in dem alle Punkte Platz haben (ohne Punkte: das ganze Land).
  // Verdeckt ein Schild (obstacles) eines der Männchen, rückt der Ausschnitt daneben oder darunter.
  fit(pts, max = 5) {
    const c = this.c, a = this.area(this.insetsTo), k0 = this.baseK(a);
    if (!pts || !pts.length) return { x: c.w / 2, y: c.h / 2, k: k0 };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const into = (l, t) => {
      const w = a.x + a.w / 2 - l, h = a.y + a.h / 2 - t, pad = Math.min(w, h) * 0.17;
      const k = clamp(Math.min((w - 2 * pad) / Math.max(1, x1 - x0), (h - 2 * pad) / Math.max(1, y1 - y0)), k0, k0 * max);
      const z = clamp((k / k0 - 1) / 0.5, 0, 1); // nah an der Gesamtansicht lieber ganz zeigen
      const cx = (x0 + x1) / 2 - (l + w / 2 - a.x) / k, cy = (y0 + y1) / 2 - (t + h / 2 - a.y) / k;
      return this.limited({ k, x: c.w / 2 + (cx - c.w / 2) * z, y: c.h / 2 + (cy - c.h / 2) * z }, a);
    };
    const L = a.x - a.w / 2, T = a.y - a.h / 2, first = into(L, T), obs = this.obstacles || [], fh = this.figH(k0);
    const hidden = (cam) => pts.filter(([x, y]) => { const sx = (x - cam.x) * cam.k + a.x, sy = (y - cam.y) * cam.k + a.y; return obs.some((r) => sx + fh * 0.4 > r.x && sx - fh * 0.4 < r.x + r.w && sy > r.y && sy - fh * 1.1 < r.y + r.h); }).length;
    const bad = hidden(first);
    if (!bad) return first;
    const more = obs.flatMap((r) => [into(L, Math.max(T, r.y + r.h + 10)), into(Math.max(L, r.x + r.w + 10), T)]).map((cam) => [hidden(cam), cam]).filter(([n]) => n < bad).sort((p, q) => p[0] - q[0] || q[1].k - p[1].k);
    return more[0]?.[1] || first;
  }

  resetView(ms = 500) { this.follow = { pts: null, max: 1 }; this.fly(this.c ? this.fit(null) : this.cam, ms); }

  focus(pts, ms = 900, max = 5) { this.follow = { pts, max }; this.fly(this.fit(pts, max), ms); }

  fly(to, ms) {
    const f = { ...this.cam };
    this.camTo = to;
    if (!ms || this.reduced) { this.anims.delete('cam'); this.cam = to; this.draw(); this.opts.onView?.(this.zoomed()); return; }
    this.tween('cam', 0, 1, ms, (v) => {
      if (v >= 1) { this.cam = to; return; }
      const k = Math.exp(Math.log(f.k) + (Math.log(to.k) - Math.log(f.k)) * v);
      // Mitte so mitführen, dass die Bewegung am Bildschirm gleichmäßig wirkt
      const u = Math.abs(to.k - f.k) < 1e-9 ? v : (1 / f.k - 1 / k) / (1 / f.k - 1 / to.k);
      this.cam = { k, x: f.x + (to.x - f.x) * u, y: f.y + (to.y - f.y) * u };
    }, EASE.inOut).then(() => this.opts.onView?.(this.zoomed()));
  }

  limited(cam, a = this.area()) {
    const c = this.c, k0 = this.baseK(a), k = clamp(cam.k, k0 * 0.9, k0 * 9);
    const lim = (v, size, view) => { const half = view / 2 / k, m = size * 0.1; return half * 2 >= size + 2 * m ? size / 2 : clamp(v, half - m, size - half + m); };
    return { k, x: lim(cam.x, c.w, a.w), y: lim(cam.y, c.h, a.h) };
  }

  limit() { this.cam = this.limited(this.cam); }

  zoomed() { return this.cam.k > this.baseK() * 1.12; }

  zoomBy(f, sx, sy, ms = 0) {
    this.follow = null;
    if (!ms) this.touched = performance.now();
    const a = this.area();
    if (sx === undefined) { sx = a.x; sy = a.y; }
    const [mx, my] = this.toMap(sx, sy);
    const k = clamp(this.cam.k * f, this.baseK(), this.baseK() * 9);
    const to = this.limited({ k, x: mx - (sx - a.x) / k, y: my - (sy - a.y) / k });
    this.fly(to, ms);
    if (!ms) this.opts.onView?.(this.zoomed());
  }

  toScreen(x, y, cam = this.cam) { const a = this.area(); return [(x - cam.x) * cam.k + a.x, (y - cam.y) * cam.k + a.y]; }

  toMap(sx, sy) { const a = this.area(); return [(sx - a.x) / this.cam.k + this.cam.x, (sy - a.y) / this.cam.k + this.cam.y]; }

  // Gut verteilte Standplätze im Land (für Lobby und Vorführung)
  spots(n) {
    const c = this.c;
    if (!c.spots) {
      const all = [], G = 26, box = c.outline.map((p) => p[0]).sort((a, b) => b.length - a.length).slice(0, 1);
      const edge = thin(box[0], c.w / 160);
      for (let i = 1; i < G; i++) for (let j = 1; j < G; j++) {
        const x = (c.w * i) / G, y = (c.h * j) / G;
        if (!hit(edge, x, y)) continue;
        let d = Infinity;
        for (const [a, b] of edge) d = Math.min(d, Math.hypot(a - x, b - y));
        if (d > c.w * 0.022) all.push([Math.round(x), Math.round(y)]);
      }
      const out = [all.reduce((a, b) => (Math.hypot(b[0] - c.w * 0.62, b[1] - c.h * 0.55) < Math.hypot(a[0] - c.w * 0.62, a[1] - c.h * 0.55) ? b : a))];
      while (out.length < 10 && all.length) out.push(all.reduce((a, b) => (far(b, out) > far(a, out) ? b : a)));
      c.spots = out;
    }
    return c.spots.slice(0, n);
  }

  // ---------- Bewegung ----------
  tween(key, from, to, ms, fn, ease = EASE.out) {
    return new Promise((res) => {
      if (!ms || (this.reduced && key !== 'links')) { this.anims.delete(key); fn(to); this.draw(); res(); return; }
      this.anims.set(key, { from, to, ms, fn, ease, t0: performance.now(), res });
      this.draw();
    });
  }

  draw(now) {
    if (this.dead) return;
    if (now) { cancelAnimationFrame(this.raf); this.raf = 0; this.frame(performance.now()); return; }
    if (!this.raf) this.raf = requestAnimationFrame((t) => { this.raf = 0; this.frame(t); });
  }

  frame(t) {
    if (this.dead || !this.vw) return;
    for (const [k, a] of [...this.anims]) {
      const u = clamp((t - a.t0) / a.ms, 0, 1);
      a.fn(a.from + (a.to - a.from) * a.ease(u));
      if (u >= 1) { if (this.anims.get(k) === a) this.anims.delete(k); a.res(); }
    }
    if (this.c) {
      this.ground(t);
      this.overlay();
      this.placePins();
      if (!this.loupeEl.hidden) this.paintLoupe();
    }
    if (this.anims.size) this.draw();
  }

  // Untere Ebene: das Land
  ground(t) {
    const a = this.area(), st = { cam: { ...this.cam }, ox: a.x, oy: a.y, al: { ...this.alpha } }, key = this.stamp(st);
    const flight = GROUND.some((k) => this.anims.has(k)), moving = flight || t - this.touched < 140, quick = this.slow && moving && !!this.shown.key;
    if (this.shown.key === key && (this.shown.crisp || quick)) return;
    if (quick) {
      if (flight) this.flight(t, st);
      else {
        if (this.shown.crisp) this.A = this.grab(this.A);
        this.compose(st, this.A, this.over, 0);
        clearTimeout(this.rest); this.rest = setTimeout(() => this.draw(), 160);
      }
      this.shown = { ...st, key, crisp: false };
      return;
    }
    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    if (this.B?.key === key) g.drawImage(this.B.cv, 0, 0);
    else this.paintLand(g, st, this.dpr);
    this.shown = { ...st, key, crisp: true };
    this.B = null;
    if (this.slow && !this.zoomed()) this.over = this.grab(this.over);
    if (moving && !this.slow) this.pace(t);
  }

  stamp({ cam, ox, oy, al }) {
    return [this.c.id, cam.x.toFixed(2), cam.y.toFixed(2), cam.k.toPrecision(6), ox.toFixed(1), oy.toFixed(1), al.states.toFixed(3), al.districts.toFixed(3), al.water.toFixed(3), al.relief.toFixed(3), this.relief ? 1 : 0, this.themeN].join('|');
  }

  // Wie lange braucht das Gerät für ein bewegtes Bild? Bei weniger als etwa 30 in der Sekunde umschalten
  pace(t) {
    requestAnimationFrame((u) => {
      if (this.slow || u - t > 1500) return;
      this.paces = [...this.paces.slice(-6), u - t];
      const l = [...this.paces].sort((a, b) => a - b);
      if (l.length >= 5 && l[Math.floor((l.length - 1) / 2)] > 31) this.slow = true;
    });
  }

  // Fertiges Bild der unteren Ebene aufheben (samt Ausschnitt, den es zeigt)
  grab(old) {
    const cv = this.sheet(old?.cv), g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'copy';
    g.drawImage(this.canvas, 0, 0);
    g.globalCompositeOperation = 'source-over';
    return { ...this.shown, cv };
  }

  sheet(old) {
    const cv = old || document.createElement('canvas');
    if (cv.width !== this.canvas.width || cv.height !== this.canvas.height) { cv.width = this.canvas.width; cv.height = this.canvas.height; }
    return cv;
  }

  // Flug oder Überblendung: das Endbild einmal zeichnen, dann vom jetzigen Bild hinüberziehen
  flight(t, st) {
    const e = this.area(this.insetsTo), end = { cam: this.anims.has('cam') ? this.camTo : this.cam, ox: e.x, oy: e.y, al: { ...this.alphaTo } }, key = this.stamp(end);
    if (this.B?.key !== key) {
      this.A = this.grab(this.A);
      const cv = this.sheet(this.B?.cv), g = cv.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      this.paintLand(g, end, this.dpr);
      this.B = { ...end, key, cv, t0: t, t1: Math.max(...GROUND.map((k) => this.anims.get(k)).filter(Boolean).map((a) => a.t0 + a.ms)) };
    }
    const u = clamp((t - this.B.t0) / Math.max(1, this.B.t1 - this.B.t0), 0, 1);
    this.compose(st, this.A, this.B, this.B.cam.k < this.A.cam.k ? Math.min(1, u * 3) : u);
  }

  // Zwei Bilder im Ausschnitt `st` zeigen: gemeinsam gedeckte Fläche im Verhältnis p gemischt
  compose(st, A, B, p) {
    const g = this.ctx, d = this.dpr, W = this.canvas.width, H = this.canvas.height;
    const place = (s) => {
      if (!s) return null;
      const f = st.cam.k / s.cam.k, x = (st.ox + (s.cam.x - st.cam.x) * st.cam.k - s.ox * f) * d, y = (st.oy + (s.cam.y - st.cam.y) * st.cam.k - s.oy * f) * d;
      return { cv: s.cv, f, x, y, x0: clamp(Math.round(x), 0, W), y0: clamp(Math.round(y), 0, H), x1: clamp(Math.round(x + W * f), 0, W), y1: clamp(Math.round(y + H * f), 0, H) };
    };
    const a = place(A), b = place(B), both = a && b ? { x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) } : null;
    const box = (r) => { if (r && r.x1 > r.x0 && r.y1 > r.y0) g.rect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0); };
    const within = (rects, draw) => { g.save(); g.beginPath(); rects.forEach(box); g.clip('evenodd'); draw(); g.restore(); };
    const put = (q, alpha, op = 'source-over') => { g.globalAlpha = alpha; g.globalCompositeOperation = op; g.setTransform(q.f, 0, 0, q.f, q.x, q.y); g.drawImage(q.cv, 0, 0); g.setTransform(1, 0, 0, 1, 0, 0); };
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    if (a) within([a, both], () => put(a, 1));
    if (b) within([b, both], () => put(b, 1));
    if (both) within([both], () => { if (p < 1) put(a, 1 - p); if (p > 0) put(b, p, p < 1 ? 'lighter' : 'source-over'); });
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  // Obere Ebene: Ziel und Linien
  overlay() {
    const busy = (this.target && this.alpha.target >= 0.01) || this.links.some((l) => (l.t ?? 1) > 0);
    const key = busy ? `${this.shown.key}|${this.alpha.target.toFixed(3)}|${this.links.map((l) => [l.x0, l.y0, (l.t ?? 1).toFixed(3)])}` : '';
    if (key === this.topKey && this.target === this.topTarget) return;
    this.topKey = key; this.topTarget = this.target;
    const g = this.topCtx, a = this.area();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.top.width, this.top.height);
    if (busy) this.paintTop(g, { cam: this.cam, ox: a.x, oy: a.y }, this.dpr);
  }

  // Zeichenfläche auf Karteneinheiten stellen; liefert die Funktion für Strichstärken in Pixeln
  aim(g, { cam, ox, oy }, dpr, big = 1) {
    const k = cam.k;
    g.setTransform(k * dpr, 0, 0, k * dpr, (ox - cam.x * k) * dpr, (oy - cam.y * k) * dpr);
    g.lineJoin = 'round'; g.lineCap = 'round';
    return (px) => { g.lineWidth = (px * big) / k; };
  }

  paintLand(g, st, dpr, big) {
    const c = this.c, th = this.theme, k = st.cam.k, L = this.lod[k * dpr > 0.075 ? 0 : 1], { al } = st, lw = this.aim(g, st, dpr, big);
    if (this.glow) {
      g.globalAlpha = th.glowA;
      const q = this.glow, s = 1 / q.k;
      g.drawImage(q.cv, -q.m * s, -q.m * s, q.cv.width * s, q.cv.height * s);
      g.globalAlpha = 1;
    }
    // Kante der Landplatte
    const depth = clamp(k * c.w * 0.0085, 3, 11);
    g.fillStyle = th.edge;
    g.fill(this.side(depth / k, k * dpr > 0.075 ? 0 : 14));
    const grad = g.createLinearGradient(0, 0, 0, c.h);
    grad.addColorStop(0, th.land); grad.addColorStop(1, th.land2);
    g.fillStyle = grad; g.fill(L.land);
    if (al.relief > 0.01 && this.relief) { g.globalAlpha = al.relief; g.drawImage(this.relief, 0, 0, c.w, c.h); g.globalAlpha = 1; }
    if (al.water > 0.01) {
      g.globalAlpha = al.water;
      g.strokeStyle = '#4b98dc';
      L.rivers.forEach((p, i) => { lw([2.5, 1.7, 1.05][i]); g.stroke(p); });
      g.fillStyle = '#5aa9ea'; g.strokeStyle = '#2f7cc4'; lw(0.7);
      L.lakes.forEach((p) => { g.fill(p); g.stroke(p); });
      g.globalAlpha = 1;
    }
    g.strokeStyle = th.line;
    if (al.districts > 0.01) { g.globalAlpha = al.districts * 0.42; lw(0.8); g.stroke(L.districts); }
    if (al.states > 0.01 || al.districts > 0.01) { g.globalAlpha = Math.max(al.states * 0.62, al.districts * 0.55); lw(al.districts > 0.5 ? 1.7 : 1.4); g.stroke(L.states); }
    g.globalAlpha = 1; lw(1.7); g.stroke(L.border);
  }

  paintTop(g, st, dpr, big) {
    const lw = this.aim(g, st, dpr, big);
    this.paintTarget(g, st.cam.k, lw);
    this.paintLinks(g, st.cam.k, lw);
  }

  // Seitenfläche der Landplatte: alle Kanten, die nach unten schauen, ein Stück hinuntergezogen.
  // Auf gerundete Tiefen gemerkt, damit beim Zoomen nicht jedes Bild neu gerechnet wird.
  side(d, min) {
    const step = Math.round(Math.log(d) * 7), key = `${step}|${min}`;
    if (!this.sides.has(key)) {
      const q = Math.exp(step / 7), p = new Path2D();
      for (const poly of this.c.outline) poly.forEach((ring, hole) => {
        const l = min ? thin(ring, min) : ring, n = l.length, want = (turn(l) > 0) === !hole ? -1 : 1;
        const down = (i) => Math.sign(l[(i + 1) % n][0] - l[i % n][0]) === want;
        let s = 0;
        while (s < n && down(s)) s++;
        for (let i = s; i < s + n;) {
          if (!down(i)) { i++; continue; }
          const run = [l[i % n]];
          while (i < s + n && down(i)) run.push(l[++i % n]);
          run.forEach(([x, y], k) => (k ? p.lineTo(x, y) : p.moveTo(x, y)));
          for (let k = run.length - 1; k >= 0; k--) p.lineTo(run[k][0], run[k][1] + q);
          p.closePath();
        }
      });
      if (this.sides.size > 14) this.sides.delete(this.sides.keys().next().value);
      this.sides.set(key, p);
    }
    return this.sides.get(key);
  }

  paintTarget(g, k, lw) {
    const t = this.target, a = this.alpha.target;
    if (!t || a < 0.01) return;
    if (t.radius) {
      g.globalAlpha = a * 0.9; g.fillStyle = 'rgba(255,210,63,.42)'; g.strokeStyle = '#23264d'; lw(1.2);
      g.beginPath(); g.arc(t.x, t.y, t.radius * a, 0, TAU); g.fill(); g.setLineDash([5 / k, 5 / k]); g.stroke(); g.setLineDash([]);
    }
    if (t.area) {
      g.globalAlpha = a; g.fillStyle = t.water ? '#2f8fe6' : '#ffd23f'; g.strokeStyle = '#23264d';
      if (!t.water) g.globalAlpha = a * 0.86;
      g.fill(t.area); g.globalAlpha = a; lw(6); g.strokeStyle = '#ffffff'; g.stroke(t.area); lw(2.6); g.strokeStyle = '#23264d'; g.stroke(t.area);
    }
    if (t.lines) {
      const len = t.len || 1;
      g.globalAlpha = 1; g.setLineDash([len * a, len * 2]);
      g.strokeStyle = '#ffffff'; lw(10); g.stroke(t.lines); g.strokeStyle = '#23264d'; lw(7); g.stroke(t.lines); g.strokeStyle = '#39a0f5'; lw(4.2); g.stroke(t.lines);
      g.setLineDash([]);
    }
    g.globalAlpha = 1;
  }

  paintLinks(g, k, lw) {
    for (const l of this.links) {
      const t = l.t ?? 1;
      if (t <= 0) continue;
      const x = l.x0 + (l.x1 - l.x0) * t, y = l.y0 + (l.y1 - l.y0) * t;
      g.beginPath(); g.moveTo(l.x0, l.y0); g.lineTo(x, y);
      g.strokeStyle = 'rgba(255,255,255,.95)'; lw(l.me ? 7 : 5.4); g.stroke();
      g.strokeStyle = l.color; lw(l.me ? 4 : 2.8); g.stroke();
    }
  }

  // ---------- Männchen und Schilder ----------
  // pins: [{key, x, y, html, cls, z, hop, spread}]
  setPins(list) {
    const seen = new Set();
    for (const p of list) {
      seen.add(p.key);
      let o = this.pins.get(p.key);
      if (!o) {
        const el = document.createElement('div');
        o = { el, x: p.x, y: p.y, html: null, cls: '' };
        this.pins.set(p.key, o);
        this.pinsEl.append(el);
      }
      if (o.html !== p.html) { o.el.innerHTML = p.html; o.html = p.html; }
      const cls = `pin ${p.cls || ''}`;
      if (o.cls !== cls) { o.el.className = cls; o.cls = cls; }
      if (p.color && o.color !== p.color) { o.color = p.color; o.el.style.setProperty('--c', p.color); }
      o.spread = !!p.spread; o.z = p.z || 0;
      if (o.x !== p.x || o.y !== p.y) {
        if (p.hop && !this.reduced) this.hop(o, p.x, p.y); else { this.anims.delete(`hop:${p.key}`); o.x = p.x; o.y = p.y; o.lift = 0; }
      }
      o.key = p.key;
    }
    for (const [k, o] of this.pins) {
      if (seen.has(k)) continue;
      this.pins.delete(k);
      this.anims.delete(`hop:${k}`);
      o.el.classList.add('leave');
      setTimeout(() => o.el.remove(), 260);
    }
    this.draw();
  }

  hop(o, x, y) {
    const x0 = o.x, y0 = o.y, [ax, ay] = this.toScreen(x0, y0), [bx, by] = this.toScreen(x, y), dist = Math.hypot(ax - bx, ay - by);
    o.tx = x; o.ty = y;
    this.tween(`hop:${o.key}`, 0, 1, clamp(170 + dist * 0.55, 190, 420), (v) => { o.x = x0 + (x - x0) * v; o.y = y0 + (y - y0) * v; o.lift = Math.sin(v * Math.PI) * clamp(dist * 0.28, 8, 60); }, EASE.lin);
  }

  placePins() {
    const list = [...this.pins.values()], fh = this.figH();
    this.pinsEl.style.setProperty('--fh', `${fh}px`);
    const pos = list.map((o) => { const [x, y] = this.toScreen(o.x, o.y); return { o, x, y, sx: x, sy: y }; });
    // Männchen, die fast am selben Fleck stehen, auseinanderrücken, aber nicht aus dem Bild
    // oder unter die Ergebnisliste
    const grp = pos.filter((p) => p.o.spread), gap = fh * 0.62, L = fh * 0.38, R = this.freeRight() - fh * 0.38;
    for (const p of grp) p.in = p.x > -2 && p.x < R + fh * 0.4;
    const keep = (p) => { if (p.in) p.sx = clamp(p.sx, L, R); };
    grp.forEach(keep);
    for (let it = 0; it < 40; it++) {
      let moved = false;
      for (let i = 0; i < grp.length; i++) for (let j = i + 1; j < grp.length; j++) {
        const a = grp[i], b = grp[j];
        if (Math.abs(a.sy - b.sy) > fh * 0.5) continue;
        const dx = b.sx - a.sx, need = gap - Math.abs(dx);
        if (need > 0.5) { const s = dx === 0 ? (i % 2 ? 1 : -1) : Math.sign(dx); a.sx -= (s * need) / 2; b.sx += (s * need) / 2; keep(a); keep(b); moved = true; }
      }
      if (!moved) break;
    }
    for (const p of pos) if (p.o.cls.includes('target')) this.raiseLabel(p, pos, fh);
    for (const p of pos) {
      const { o } = p;
      o.el.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0)`;
      o.el.style.zIndex = String(Math.round(p.y) + 100 + o.z * 5000);
      const dx = p.sx - p.x;
      if (o.dx !== dx || o.l0 !== o.lift) { o.dx = dx; o.l0 = o.lift; o.el.style.setProperty('--dx', `${dx.toFixed(1)}px`); o.el.style.setProperty('--lift', `${(-(o.lift || 0)).toFixed(1)}px`); o.el.classList.toggle('off', Math.abs(dx) > 3); }
    }
  }

  // Bis wohin reicht rechts die freie Karte?
  freeRight() { return this.vw - Math.max(0, (this.insetsTo || this.insets).r - 8); }

  // Das Namensschild am Ziel so setzen, dass es kein Männchen und kein Bedienfeld verdeckt:
  // darüber, sonst darunter, sonst gar nicht (der Name steht ja groß am Schild)
  raiseLabel(p, pos, fh) {
    const { o } = p, mark = o.el.querySelector('.mark'), b = mark?.querySelector('b');
    if (!b) return;
    if (o.lblFor !== o.html + fh) { o.lblFor = o.html + fh; o.lblW = b.offsetWidth; o.lblH = b.offsetHeight; }
    // Am Rand rückt das Schild am Pfosten zur Seite, damit der Name ganz zu sehen ist
    const half = o.lblW / 2, right = this.freeRight(), side = clamp(clamp(p.x, half + 6, Math.max(half + 6, right - half)) - p.x, 10 - half, half - 10);
    if (o.side !== side) { o.side = side; o.el.style.setProperty('--side', `${side.toFixed(1)}px`); }
    const near = pos.filter((q) => q !== p && Math.abs(q.sx - p.x - side) < half + fh * 0.34).map((q) => [p.y - q.y - fh * 0.1, p.y - q.y + fh * 1.2]);
    const top = (this.insetsTo || this.insets).t, bottom = this.vh - (this.insetsTo || this.insets).b;
    let up = fh * (mark.classList.contains('mountain') ? 0.72 : 1.12), down = 20;
    for (const [lo, hi] of near.sort((x, y) => x[0] - y[0])) if (up < hi && up + o.lblH > lo) up = hi;
    for (const [lo, hi] of near.sort((x, y) => y[1] - x[1])) if (-down > lo && -down - o.lblH < hi) down = -lo + 2;
    const x0 = p.x + side - half, clear = (y) => !(this.obstacles || []).some((r) => x0 < r.x + r.w && x0 + o.lblW > r.x && y < r.y + r.h && y + o.lblH > r.y);
    const fitsUp = p.y - up - o.lblH > top - 8 && clear(p.y - up - o.lblH), fitsDown = p.y + down + o.lblH < bottom && clear(p.y + down);
    const how = fitsUp ? 'up' : fitsDown ? 'down' : 'off', v = how === 'up' ? up : -down - o.lblH;
    if (o.lbl !== how + v) { o.lbl = how + v; mark.dataset.label = how; o.el.style.setProperty('--post', `${v.toFixed(1)}px`); }
  }

  figH(k = this.c && this.baseK()) { const w = this.c ? k * Math.max(this.c.w, this.c.h * 1.1) : 300; return clamp(w * 0.092, 40, this.opts.maxFig || 104); }

  pinEl(key) { return this.pins.get(key)?.el; }

  // ---------- Lupe ----------
  showLoupe(sx, sy) {
    const S = 132, d = this.dpr;
    if (this.loupeEl.hidden) { this.loupeEl.width = S * d; this.loupeEl.height = S * d; this.loupeEl.hidden = false; }
    let x = sx - S / 2, y = sy - S - 62;
    if (y < 4) { y = clamp(sy - S / 2 - 20, 4, this.vh - S - 4); x = sx > this.vw / 2 ? sx - S - 56 : sx + 56; }
    this.loupeEl.style.transform = `translate(${clamp(x, 4, this.vw - S - 4)}px,${y}px)`;
    this.draw();
  }

  hideLoupe() { this.loupeEl.hidden = true; }

  paintLoupe() {
    const g = this.loupeEl.getContext('2d'), d = this.dpr, S = 132, p = this.guess;
    if (!p) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = this.opts.sky?.() || '#8a90c4'; g.fillRect(0, 0, S * d, S * d);
    this.paintLand(g, { cam: { x: p[0], y: p[1], k: this.cam.k * 2.4 }, ox: S / 2, oy: S / 2, al: this.alpha }, d, 1.3);
    g.setTransform(d, 0, 0, d, 0, 0);
    const c = S / 2;
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 5;
    const cross = () => { g.beginPath(); g.moveTo(c - 20, c); g.lineTo(c - 6, c); g.moveTo(c + 6, c); g.lineTo(c + 20, c); g.moveTo(c, c - 20); g.lineTo(c, c - 6); g.moveTo(c, c + 6); g.lineTo(c, c + 20); g.stroke(); };
    cross(); g.strokeStyle = '#e5383b'; g.lineWidth = 2.6; cross();
    g.fillStyle = '#e5383b'; g.beginPath(); g.arc(c, c, 2.2, 0, TAU); g.fill();
  }

  // ---------- Bedienung ----------
  bind() {
    const h = this.host, P = this.ptr = new Map();
    let mode = '', st = null, pinch = null, timer = 0, flew = false;
    const at = (e) => { const r = h.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const setGuess = (sx, sy, how) => {
      const [x, y] = this.toMap(sx, sy), c = this.c, m = 0.06;
      const q = [Math.round(clamp(x, -c.w * m, c.w * (1 + m))), Math.round(clamp(y, -c.h * m * 2, c.h * (1 + m * 2)))];
      this.guess = q;
      this.opts.onPick?.(q, how);
    };
    const onFigure = (p) => {
      if (!this.guess) return null;
      const [x, y] = this.toScreen(...this.guess), fh = this.figH(), pad = st?.touch ? 14 : 4;
      return p.x > x - fh * 0.42 - pad && p.x < x + fh * 0.42 + pad && p.y > y - fh - pad && p.y < y + 14 + pad ? { x: x - p.x, y: y - p.y } : null;
    };
    h.addEventListener('pointerdown', (e) => {
      if (!this.c || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest?.('button,a')) return;
      const p = at(e);
      P.set(e.pointerId, p);
      try { h.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ }
      flew = this.anims.delete('cam') || (P.size > 1 && flew);
      if (P.size === 1) {
        st = { ...p, t: performance.now(), moved: false, prev: this.guess, touch: e.pointerType !== 'mouse', off: { x: 0, y: 0 } };
        const grab = this.canPick && onFigure(p);
        if (this.canPick && (grab || !this.zoomed())) {
          mode = 'drag';
          if (grab) st.off = grab; else setGuess(p.x, p.y, 'jump');
          if (st.touch) { clearTimeout(timer); timer = setTimeout(() => { if (mode === 'drag') { this.opts.onCarry?.(true); this.showLoupe(p.x + st.off.x, p.y + st.off.y); } }, 130); }
        } else mode = 'pan';
      } else if (P.size === 2) {
        clearTimeout(timer); this.hideLoupe(); this.opts.onCarry?.(false);
        if (mode === 'drag' && performance.now() - st.t < 500) { this.guess = st.prev; this.opts.onPick?.(st.prev, 'undo'); }
        mode = 'pinch';
        const [a, b] = [...P.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: this.cam.k, m: this.toMap((a.x + b.x) / 2, (a.y + b.y) / 2) };
        this.follow = null;
      }
    });
    h.addEventListener('pointermove', (e) => {
      if (!P.has(e.pointerId)) return;
      const p = at(e), last = P.get(e.pointerId);
      P.set(e.pointerId, p);
      if (mode === 'pinch' && P.size >= 2) {
        const [a, b] = [...P.values()], ar = this.area();
        const k = clamp((pinch.k * Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(20, pinch.d), this.baseK() * 0.92, this.baseK() * 9);
        this.cam = this.limited({ k, x: pinch.m[0] - ((a.x + b.x) / 2 - ar.x) / k, y: pinch.m[1] - ((a.y + b.y) / 2 - ar.y) / k });
        this.touched = performance.now();
        this.draw();
        return;
      }
      if (!st) return;
      if (!st.moved && Math.hypot(p.x - st.x, p.y - st.y) > (st.touch ? 6 : 3)) st.moved = true;
      if (!st.moved) return;
      if (mode === 'drag') {
        this.opts.onCarry?.(true);
        setGuess(p.x + st.off.x, p.y + st.off.y, 'drag');
        if (st.touch) this.showLoupe(p.x + st.off.x, p.y + st.off.y);
      } else if (mode === 'pan' && this.zoomed()) {
        this.follow = null;
        this.cam = this.limited({ k: this.cam.k, x: this.cam.x - (p.x - last.x) / this.cam.k, y: this.cam.y - (p.y - last.y) / this.cam.k });
        this.touched = performance.now();
        this.draw();
      }
    });
    const up = (e) => {
      if (!P.delete(e.pointerId)) return;
      clearTimeout(timer);
      this.hideLoupe();
      if (mode === 'drag') { this.opts.onCarry?.(false); this.opts.onDrop?.(); }
      if (mode === 'pan' && st && !st.moved && e.type === 'pointerup') { if (this.canPick) { setGuess(st.x, st.y, 'jump'); this.opts.onDrop?.(); } else this.opts.onTap?.(st); }
      if (mode === 'pinch') { if (this.cam.k < this.baseK() * 1.06) this.resetView(180); this.opts.onView?.(this.zoomed()); }
      mode = P.size ? 'wait' : '';
      if (P.size) return;
      st = null;
      // Ein Tipp hält die fahrende Karte nur an, danach fährt sie fertig. Wer schiebt oder zoomt, behält seinen Ausschnitt.
      if (flew && this.follow) this.fly(this.fit(this.follow.pts, this.follow.max), 350);
      flew = false;
    };
    h.addEventListener('pointerup', up);
    h.addEventListener('pointercancel', up);
    h.addEventListener('wheel', (e) => {
      if (!this.c || e.target.closest?.('.scroll')) return;
      e.preventDefault();
      const p = at(e);
      this.zoomBy(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 24 : 1), -240, 240) * (e.ctrlKey ? 0.012 : 0.0022)), p.x, p.y);
    }, { passive: false });
    h.addEventListener('contextmenu', (e) => e.preventDefault());
  }
}

const far = (p, list) => Math.min(...list.map((q) => Math.hypot(p[0] - q[0], (p[1] - q[1]) * 1.35)));
function hit(r, x, y) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; }

// Umlaufsinn eines Rings (positiv: im Uhrzeigersinn, y zeigt nach unten)
function turn(l) { let a = 0; for (let i = 0, n = l.length; i < n; i++) { const p = l[i], q = l[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a; }

// Punkte weglassen, die näher als `min` am letzten behaltenen liegen
function thin(l, min) {
  if (l.length < 4) return l;
  const o = [l[0]]; let p = l[0];
  for (let i = 1; i < l.length - 1; i++) if (Math.abs(l[i][0] - p[0]) + Math.abs(l[i][1] - p[1]) >= min) { p = l[i]; o.push(p); }
  o.push(l[l.length - 1]);
  return o;
}

export function pathOf(lines, close) {
  const p = new Path2D();
  for (const l of lines) {
    if (l.length < 2) continue;
    p.moveTo(l[0][0], l[0][1]);
    for (let i = 1; i < l.length; i++) p.lineTo(l[i][0], l[i][1]);
    if (close) p.closePath();
  }
  return p;
}
