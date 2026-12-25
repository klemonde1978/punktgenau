// Lobby: Code, Leute auf der Karte, Einstellungen, Los
import { h, btn, iconBtn, icon, sheet, toast } from './dom.js';
import { wordmark, plate, head, figure, figName, colorOf, pinHtml, chip } from './parts.js';
import { MAX_PLAYERS, COUNTRIES } from '../game.js';
import { FIG_COUNT } from '../room.js';
import { LEVELS, kindName } from '../text.js';
import { qrSvg } from '../qr.js';
import { openSettings } from './settings.js';
import { openMenu } from './menu.js';
import { sound } from '../sound.js';

export class Lobby {
  constructor(table) {
    this.t = table;
    const { tv, solo } = table;
    this.seen = new Set();
    this.plate = h('div');
    const invite = solo ? null : !table.link
      ? h('div.invite', this.plate, h('p.host', 'Vorschau: Öffne dieselbe Seite am zweiten Gerät und tipp dort den Code ein.'))
      : tv
      ? h('div.invite.tv-invite', h('div.qrbox', { html: qrSvg(table.link) }), h('div.stack', h('p.big', 'Mit dem Handy scannen und mitspielen'), this.plate, h('p.host', location.host + location.pathname.replace(/\/$/, ''))))
      : h('div.invite', this.plate, h('div.row', btn('soft', 'Einladen', () => table.share(), 'share'), btn('soft', 'QR-Code', () => table.invite(), 'qr')));
    this.crew = h('button.crewline', { type: 'button', onclick: () => this.people() });
    this.chips = h('div.chips');
    this.change = btn('soft', 'Einstellen', () => this.settings(), 'gear');
    this.go = btn('primary', 'Los geht’s', () => { sound.play('tap'); table.room.ask('start'); });
    this.info = h('p.waitline');
    this.el = h('div.lobby',
      h('header', { 'data-fit': 't|float' }, wordmark(tv ? '' : 'small'), invite),
      h('div.corner', iconBtn('door', 'Menü', () => openMenu(table))),
      h('section.card', { 'data-fit': 'b|float' }, this.crew, h('div.setline', this.chips, this.change), this.go, this.info));
  }

  mounted() { this.t.app.map.resetView(400); }
  destroy() { this.panel?.close(); }

  sync(S) {
    const t = this.t, { room, app, land } = t, boss = room.boss, map = app.map, st = S.set;
    this.plate.replaceChildren(plate(t.o.code, st.c));
    map.canPick = false; map.links = []; map.alpha.target = 0;
    map.setLayers({ states: st.st, districts: st.di, water: st.wa, relief: st.re }, 450);
    const spots = map.spots(10);
    map.setPins(S.pl.map((p, i) => ({ key: `p${p.i}`, x: spots[i][0], y: spots[i][1], html: pinHtml(p.f, { name: t.name(p) }), color: colorOf(p.f), cls: `enter${p.o ? '' : ' dim'}${p.i === room.id ? ' mine' : ''}`, hop: true })));
    const on = S.pl.filter((p) => p.o).length;
    this.crew.replaceChildren(h('span.heads', S.pl.slice(0, 10).map((p) => head(p.f, p.o ? '' : 'off'))), h('span.count', t.solo ? (S.pl.length > 1 ? `Du gegen ${S.pl.length - 1}` : 'Du spielst allein') : S.pl.length ? `${on} von ${MAX_PLAYERS} sind da` : 'Noch niemand da'), icon('right'));
    this.chips.replaceChildren(...summary(land, st).map((x) => chip(x)));
    this.change.hidden = !boss;
    this.go.hidden = !boss;
    this.go.disabled = !S.pl.length;
    this.go.lastChild.textContent = S.pl.length ? 'Los geht’s' : 'Wartet auf Mitspieler';
    const b = S.pl.find((p) => p.i === S.b);
    this.info.hidden = boss;
    this.info.textContent = room.idx < 0 && !t.tv ? (S.pl.length >= MAX_PLAYERS ? 'Der Raum ist voll, du schaust zu.' : 'Du wirst gleich hereingelassen …') : b ? `${t.name(b)} startet das Spiel.` : 'Wer zuerst dazukommt, startet das Spiel.';
    if (this.panel) { if (!boss) this.panel.close(); else this.panel.update?.(S); }
    app.layout();
  }

  settings() { this.panel = openSettings(this.t, () => { this.panel = null; this.t.app.layout(); }); this.t.panel = this.panel; this.t.app.layout(); }

  // Wer ist da: Männchen wechseln, Computer dazu, jemanden entfernen
  people() {
    const t = this.t, { room } = t;
    const body = h('div.stack');
    const draw = () => {
      const S = t.S;
      if (!S || S.ph !== 'lobby') { s.close(); return; }
      const mine = room.idx >= 0, taken = new Set(S.pl.map((p) => p.f)), my = S.pl[room.idx]?.f;
      body.replaceChildren(
        ...(mine ? [h('h3', 'Dein Männchen'), h('div.figgrid', Array.from({ length: FIG_COUNT }, (_, f) => h(`button.figpick${f === my ? '.on' : ''}`, { type: 'button', disabled: taken.has(f) && f !== my, 'aria-label': figName(f), 'aria-pressed': String(f === my), onclick: () => { t.app.saveProf({ fig: f }); room.setMe({ fig: f }); sound.play('tap'); setTimeout(draw, 160); } }, figure(f))))] : []),
        h('h3', t.solo ? 'Am Start' : `Im Raum (${S.pl.length} von ${MAX_PLAYERS})`),
        h('ul.people', S.pl.map((p) => h('li', head(p.f, p.o ? '' : 'off'), h('b', t.name(p)), h('span.small', p.b ? `Computer, ${['', 'gemütlich', 'solide', 'stark'][p.b]}` : p.i === S.b ? 'leitet das Spiel' : p.o ? '' : 'gerade weg'),
          room.boss && p.i !== S.b ? h('span.row', !p.b && !t.solo ? iconBtn('crown', `${t.name(p)} soll das Spiel leiten`, () => { room.ask('boss', p.i); setTimeout(draw, 200); }) : null, iconBtn('close', `${t.name(p)} entfernen`, () => { room.ask('kick', p.i); setTimeout(draw, 200); })) : null))),
        room.boss && S.pl.length < MAX_PLAYERS ? h('div.stack', h('h3', 'Computer-Gegner dazu'), h('div.three', [[1, 'Gemütlich'], [2, 'Solide'], [3, 'Stark']].map(([k, n]) => btn('soft', n, () => { room.ask('bot', k); sound.play('join'); setTimeout(draw, 200); }, 'plus')))) : null);
    };
    const s = sheet(t.solo ? 'Mitspieler' : 'Wer ist da', body);
    draw();
    const old = this.sync.bind(this);
    this.sync = (S) => { old(S); if (body.isConnected) draw(); };
  }
}

export function summary(c, st) {
  const land = COUNTRIES.find((o) => o.id === st.c).n, lv = LEVELS[st.lv - 1][1].toLowerCase();
  const see = [st.st && kindName(c, 's', true), st.di && kindName(c, 'd', true), st.wa && 'Gewässer', st.re && 'Relief'].filter(Boolean);
  return [land, st.k.map((k) => kindName(c, k, true)).filter(Boolean).join(', ') || 'Orte', `Schwierigkeit: ${lv}`, `${st.n} Runden`, st.t ? `${st.t} Sekunden` : 'ohne Zeitlimit', see.length ? `Sichtbar: ${see.join(', ')}` : 'Leerer Umriss', st.ct === 'pad' ? 'Steuerkreuz' : null, st.sc === 'one' ? 'Nur der Nächste punktet' : st.sc === 'sp' ? 'Mit Tempobonus' : null, st.pa ? ['Kurze Pausen', 'Fast keine Pausen'][st.pa - 1] : null].filter(Boolean);
}
