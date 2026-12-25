// Siegerehrung: Stockerl, Auszeichnungen, Revanche
import { h, btn, iconBtn, say } from './dom.js';
import { figure, head } from './parts.js';
import { standings, awards, item, fmtKm, fmtInt } from '../game.js';
import { shareText, kindName, listOf } from '../text.js';
import { store } from '../store.js';
import { openMenu } from './menu.js';

const TITLES = [[930, 'Landvermesser', 'Vor dir ist kein Kaff sicher.'], [820, 'Fernfahrer', 'Du kennst jede Ausfahrt beim Vornamen.'], [680, 'Postler', 'Die meisten Packerl kämen an.'], [500, 'Wandersmann', 'Der Weg ist das Ziel, und du bist oft fast da.'], [300, 'Sommerfrischler', 'Die Richtung stimmt, der Rest ist Urlaub.'], [0, 'Zugereister', 'Schöne Gegend hier, gell? Nochmal!']];
const TITLES_X = [[930, 'Landvermesser', 'Vor dir ist kein Dorf sicher.'], [820, 'Fernfahrer', 'Du kennst jede Ausfahrt beim Vornamen.'], [680, 'Postbote', 'Die meisten Pakete kämen an.'], [500, 'Wandervogel', 'Der Weg ist das Ziel, und du bist oft fast da.'], [300, 'Sommergast', 'Die Richtung stimmt, der Rest ist Urlaub.'], [0, 'Neu in der Gegend', 'Schön hier, oder? Gleich nochmal!']];

export class Finale {
  constructor(t) {
    this.t = t;
    const { S, land: c, room, app } = t, one = S.set.sc === 'one';
    this.el = h('div.finale.scroll');
    const ids = S.pl.map((p) => p.i), gs = S.gs.map((row) => Object.fromEntries(S.pl.map((p, i) => [p.i, row[i]])));
    this.list = standings(c, S.set, S.q, gs, ids);
    const P = (id) => S.pl.find((p) => p.i === id), pts = (n) => (one ? `${n} ${n === 1 ? 'Punkt' : 'Punkte'}` : fmtInt(n));
    const alone = S.pl.length < 2;
    this.alone = alone;
    const buttons = h('div.stack', this.btns = h('div.stack'), t.tv || (alone && !t.solo) ? null : btn('soft', 'Ergebnis teilen', () => t.share(shareText(c, this.list, (id) => t.nameOf(id), ''), t.solo ? app.link() : t.link), 'share'));
    const corner = h('div.corner', iconBtn('door', 'Menü', () => openMenu(t)));
    if (alone) {
      const me = this.list[0], key = JSON.stringify([S.set.c, S.set.k, S.set.lv, S.set.t, S.set.n, S.set.sc, S.set.ct]), rec = store.get('best', {}), old = rec[key] || 0, isNew = me.sum > old;
      if (isNew) store.set('best', { ...rec, [key]: me.sum });
      const avg = one ? 0 : me.sum / S.set.n, [, tt, td] = (c.id === 'at' ? TITLES : TITLES_X).find((x) => avg >= x[0]);
      this.el.append(h('h1', 'Feierabend!'),
        h('div.solo-end', figure(P(me.id).f), h('b', pts(me.sum)), h('p', one ? '' : `von ${fmtInt(S.set.n * 1000)} Punkten`), isNew ? h('span.rec', old ? 'Neuer Rekord!' : 'Erster Rekord!') : h('p', `Dein Rekord: ${fmtInt(old)}`)),
        h('section.result', one ? null : h('div', h('p.big', tt), h('p.small', td)),
          h('ol.tour', S.q.map((q, i) => { const r = me.rounds[i]; return h('li', h('b', item(c, q).n, q[0] === 'p' || item(c, q).n.includes(kindName(c, q[0])) ? null : h('small', ` ${kindName(c, q[0])}`)), h('span', r ? fmtKm(r.km) : 'kein Tipp'), h('span', r ? fmtInt(r.sum) : '0')); })), buttons), corner);
      say(`${pts(me.sum)} Punkte.`);
    } else {
      const steps = [1, 2, 3].map((k) => this.list.filter((p) => p.rank === k)).map((g, i) => [i + 1, g]).filter(([, g]) => g.length);
      const rest = this.list.filter((p) => p.rank > 3), aw = awards(c, S.q, this.list);
      // Bei Gleichstand stehen mehrere auf einer Stufe: Stufe breiter, Figuren etwas kleiner
      const crowd = steps.reduce((n, [, g]) => n + Math.min(3, g.length), 0), z = Math.min(1, 3.7 / crowd);
      this.el.append(h('h1', c.id === 'at' ? 'Das Stockerl' : 'Das Podest'),
        h(`div.podium.${c.id}`, { style: { '--z': z } }, steps.map(([k, g]) => h(`div.step.p${k}`, { style: { '--w': Math.min(3, g.length) * (k === 1 ? 1.16 : 1) } }, h('div.figs', g.slice(0, 3).map((p) => figure(P(p.id).f))), h('div.block', h('b', listOf(g.map((p) => t.nameOf(p.id)))), h('strong', pts(g[0].sum)), h('i', String(k)))))),
        h('section.result', rest.length ? h('ol.rest', rest.map((p) => h('li', h('span', `${p.rank}.`), head(P(p.id).f), h('span', t.nameOf(p.id)), h('span', pts(p.sum))))) : null,
          aw.length ? h('ul.awards', aw.map((a) => h('li', head(P(a.id).f), h('span', h('b', `${a.t}: ${t.nameOf(a.id)}`), h('span', a.d))))) : null, buttons), corner);
      say(`Gewonnen: ${listOf(steps[0][1].map((p) => t.nameOf(p.id)))}.`);
    }
  }

  mounted() {
    const { app } = this.t, map = app.map;
    map.canPick = false; map.links = []; map.target = null; map.alpha.target = 0;
    map.setLayers({ states: 1, districts: 0, water: 1, relief: 1 }, 800);
    map.setPins([]);
    map.host.classList.add('dimmed');
    map.resetView(800);
    if (this.t.quiet) return;
    this.tm = setTimeout(() => { if (!this.gone) { this.t.hear('yodel'); app.confetti(1.2); } }, this.alone ? 300 : 2000);
  }

  destroy() { this.gone = true; clearTimeout(this.tm); this.t.app.map.host.classList.remove('dimmed'); }

  sync(S) {
    const { room, solo } = this.t, js = `${room.boss}${S.b}`;
    if (js === this.js) return;
    this.js = js;
    if (room.boss) this.btns.replaceChildren(btn('primary', this.alone ? 'Nochmal' : 'Revanche!', () => room.ask('start')), btn('soft', 'Andere Einstellungen', () => room.ask('lobby'), 'gear'));
    else { const b = S.pl.find((p) => p.i === S.b); this.btns.replaceChildren(h('p.waitline', b ? `${this.t.name(b)} entscheidet, wie es weitergeht.` : solo ? '' : 'Gleich geht’s weiter.')); }
  }
}
