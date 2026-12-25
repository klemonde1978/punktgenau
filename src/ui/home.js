// Startseite: Männchen und Name wählen, Spiel eröffnen oder mitspielen.
// Auf der Karte dahinter führen drei Männchen vor, wie das Spiel geht.
import { h, icon, btn, iconBtn, sheet, toast } from './dom.js';
import { wordmark, figure, figName, colorOf, pinHtml, targetHtml, sign, fitSign } from './parts.js';
import { sound, wake } from '../sound.js';
import { cleanCode, cleanName, FIG_COUNT } from '../room.js';
import { pool, seeded, botGuess, measure, shuffle } from '../game.js';
import { openHelp } from './help.js';

export class Home {
  constructor(app, code) {
    this.app = app; this.code = code;
    const p = app.prof;
    this.name = h('input.input', { id: 'name', type: 'text', maxlength: '14', autocomplete: 'nickname', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'done', value: p.name });
    this.name.value = p.name;
    this.name.addEventListener('input', () => app.saveProf({ name: this.name.value }));
    this.name.addEventListener('blur', () => { this.name.value = cleanName(this.name.value).trim(); });
    this.name.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') this.name.blur(); });
    this.fig = figure(p.fig);
    this.figLabel = h('span.label', figName(p.fig));
    this.fig.addEventListener('click', () => this.turn(1));
    this.fig.style.pointerEvents = 'auto';
    const main = code
      ? [btn('primary', 'Mitspielen', () => this.go('join', { code })), h('div.two', btn('soft', 'Eigenes Spiel', () => { this.code = ''; app.home(); }), btn('soft', 'Als Fernseher', () => this.go('join', { code, tv: true }), 'tv'))]
      : [btn('primary', 'Spiel eröffnen', () => this.go('host')), h('div.two', btn('second', 'Mitspielen', () => this.askCode()), btn('soft', 'Alleine spielen', () => this.go('solo')))];
    this.el = h('div.home',
      h('header', { 'data-fit': 't|float' }, wordmark(), h('p.lead', code ? `Raum ${code} wartet auf dich.` : 'Wo liegt das? Alle tippen auf die Karte, und wer näher dran ist, gewinnt.')),
      h('div.corner', iconBtn('help', 'So geht’s', () => openHelp()), this.mute = iconBtn(sound.on ? 'sound' : 'mute', 'Ton', () => { sound.toggle(); this.mute.replaceChildren(icon(sound.on ? 'sound' : 'mute')); })),
      h('section.card', { 'data-fit': 'b|float' },
        h('div.who',
          h('div.chooser', h('button', { type: 'button', 'aria-label': 'Voriges Männchen', onclick: () => this.turn(-1) }, icon('left')), this.fig, h('button', { type: 'button', 'aria-label': 'Nächstes Männchen', onclick: () => this.turn(1) }, icon('right'))),
          h('div.field', h('label', { for: 'name' }, 'Wie heißt du?'), this.name)),
        h('div.ctas', main),
        code ? null : h('div.foot', btn('plain', 'Dieses Gerät ist der Fernseher', () => this.go('host', { tv: true })))));
  }

  mounted() {
    const c = this.app.settings().c;
    this.app.map.canPick = false;
    this.app.map.setPins([]); this.app.map.links = []; this.app.map.target = null; this.app.map.alpha.target = 0;
    this.app.land(c).then((land) => { if (!this.gone) this.demo(land); }).catch(() => toast('Die Karte lädt nicht. Bitte Verbindung prüfen.'));
  }

  destroy() { this.gone = true; clearTimeout(this.t); this.app.map.setPins([]); this.app.map.links = []; this.app.map.alpha.target = 0; }

  turn(d) {
    const f = (this.app.prof.fig + d + FIG_COUNT) % FIG_COUNT;
    this.app.saveProf({ fig: f });
    this.fig.innerHTML = figure(f).innerHTML;
    this.fig.classList.remove('swap'); void this.fig.offsetWidth; this.fig.classList.add('swap');
    wake(); sound.play('tap');
  }

  go(kind, o = {}) {
    wake();
    if (!o.tv) {
      const n = cleanName(this.name.value).trim();
      if (!n && kind !== 'solo') { this.name.classList.remove('shake'); void this.name.offsetWidth; this.name.classList.add('shake'); this.name.focus(); toast('Sag uns noch, wie du heißt.'); return; }
      this.app.saveProf({ name: n || figName(this.app.prof.fig) });
    }
    this.app.enter(kind, { ...o, bots: kind === 'solo' ? 0 : undefined });
  }

  askCode() {
    const inp = h('input.input.code-in', { type: 'text', inputmode: 'text', autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', maxlength: '6', 'aria-label': 'Raumcode', placeholder: 'ABCD' });
    const ok = btn('primary', 'Mitspielen', () => { const c = cleanCode(inp.value); if (c.length < 4) { inp.focus(); return; } s.close(); this.go('join', { code: c }); });
    const tv = btn('plain', 'Als Fernseher zuschauen', () => { const c = cleanCode(inp.value); if (c.length < 4) { inp.focus(); return; } s.close(); this.go('join', { code: c, tv: true }); });
    ok.disabled = true;
    inp.addEventListener('input', () => { inp.value = cleanCode(inp.value); ok.disabled = inp.value.length < 4; });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok.click(); });
    const s = sheet('Mitspielen', h('div.stack', h('p', 'Vier Buchstaben, du siehst sie am Gerät der Person, die das Spiel eröffnet hat.'), inp, ok, h('div.foot', tv)), { cls: 'narrow' });
    inp.focus();
  }

  // Vorführung auf der Karte
  demo(c) {
    const map = this.app.map, rng = Math.random;
    map.setLayers({ states: 1, districts: 0, water: 0, relief: 0 }, 0);
    const list = pool(c, 'p', 1).map((e) => e[0]), spots = map.spots(4);
    let figs = [], pos = [];
    const stand = (cls = () => '') => map.setPins(figs.map((f, i) => ({ key: `d${i}`, x: pos[i][0], y: pos[i][1], html: pinHtml(f), color: colorOf(f), cls: cls(i), hop: true, spread: true })));
    const wait = (ms) => new Promise((r) => { this.t = setTimeout(r, ms); });
    const run = async () => {
      const own = this.app.prof.fig, others = shuffle([...Array(FIG_COUNT).keys()].filter((f) => f !== own)).slice(0, 2);
      figs = [own, ...others]; pos = figs.map((_, i) => spots[i]);
      stand(() => 'enter');
      while (!this.gone) {
        await wait(1500); if (this.gone) return;
        if (figs[0] !== this.app.prof.fig) { const i = figs.indexOf(this.app.prof.fig); if (i > 0) figs[i] = figs[0]; figs[0] = this.app.prof.fig; }
        const q = ['p', list[Math.floor(rng() * list.length)]], sg = sign(c, q);
        this.board?.remove();
        this.board = h('div.demo-sign', sg); this.el.append(this.board); this.placeBoard();
        await wait(1300); if (this.gone) return;
        for (let i = 0; i < figs.length; i++) { pos[i] = botGuess(c, q, [0.95, 0.5, 0.1][i], 15, seeded(`${q[1]}${i}${figs[i]}`)); stand(); await wait(420); if (this.gone) return; }
        await wait(700); if (this.gone) return;
        const m = pos.map(([x, y]) => measure(c, q, x, y)), best = Math.min(...m.map((o) => o.km)), o = c.places[q[1]];
        map.setPins([...figs.map((f, i) => ({ key: `d${i}`, x: pos[i][0], y: pos[i][1], html: pinHtml(f), color: colorOf(f), cls: m[i].km === best ? 'win' : '', spread: true })), { key: 'ziel', x: o.x, y: o.y, html: targetHtml(c, q), cls: 'target enter', z: 1 }]);
        await wait(380); if (this.gone) return;
        map.links = figs.map((f, i) => ({ x0: pos[i][0], y0: pos[i][1], x1: m[i].x, y1: m[i].y, color: colorOf(f), t: 0 }));
        map.tween('links', 0, 1, 700, (v) => map.links.forEach((l) => { l.t = v; }));
        await wait(3600); if (this.gone) return;
        map.links = []; stand(); this.board?.classList.add('leave');
      }
    };
    run();
  }

  onResize() { this.placeBoard(); }

  placeBoard() {
    if (!this.board) return;
    const m = this.app.map, [x, y] = m.toScreen(0, m.c.h * 0.02), [x2, y2] = m.toScreen(m.c.w * 0.44, m.c.h * 0.44);
    // Am breiten Schirm ragt die Karte bis neben den Schriftzug: Schild daneben, nicht darüber
    const h1 = this.el.querySelector('header').getBoundingClientRect(), left = y < h1.bottom && x < h1.right ? Math.max(x, Math.min(h1.right + 10, x2 - 140)) : x;
    Object.assign(this.board.style, { left: `${left}px`, top: `${y}px`, width: `${x2 - left}px`, height: `${y2 - y}px` });
    fitSign(this.board.firstChild);
  }
}
