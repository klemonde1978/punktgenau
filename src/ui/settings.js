// Einstellungen vor dem Spiel. Am großen Schirm daneben, damit die Karte mitlebt.
import { h, icon, iconBtn } from './dom.js';
import { COUNTRIES, KINDS, TIMES, ROUNDS, PAUSES, PRESETS, presetOf } from '../game.js';
import { LEVELS, kindName } from '../text.js';
import { SHAPES } from '../shapes.js';
import { sound } from '../sound.js';

const KICON = {
  p: '<path d="M5 10.500L12 5l7 5.500M7 9.500V19h10V9.500M10.500 19v-5h3v5"/>',
  d: '<path d="M4 6l6-2 5 3 5-2v12l-6 2-5-3-5 2zM10 4v9l5 6M10 13l-6 2"/>',
  s: '<path d="M6 21V4M6 5h12l-2.500 4L18 13H6"/>',
  r: '<path d="M4 7c3-3 5 3 8 0s5 3 8 0M4 12.500c3-3 5 3 8 0s5 3 8 0M4 18c3-3 5 3 8 0s5 3 8 0"/>',
  l: '<path d="M4 13c1-5 6-7 9-6s7 3 7 6-4 5-8 5-9-1-8-5zM9 13c1.500-1.500 3 1.500 5 0"/>',
  m: '<path d="M3 19L10 6l4 7 2-3 5 9zM8 10l2 1.500L12 10"/>',
};
const pauseText = (pa, solo) => ['Mit Countdown und Trommelwirbel.', 'Der Countdown ist kürzer, die Auflösung doppelt so schnell.', 'Kaum Countdown, das Ergebnis steht sofort da.'][pa]
  + (solo ? '' : pa ? ` Nach ${PAUSES[pa].next / 1000} Sekunden geht es von selbst weiter.` : ' Weiter geht es, wenn die Spielleitung tippt, spätestens nach einer Minute.');
const kico = (k) => { const s = icon('check'); s.innerHTML = KICON[k]; return s; };

export function openSettings(t, onclose) {
  const { room, app } = t, veil = h('div.veil.side'), body = h('div.sheet-body.scroll', { tabindex: '0' });
  let last = '';
  const set = (patch) => { sound.play('tap'); const n = { ...t.S.set, ...patch }; app.saveSettings(n); room.ask('set', patch); draw({ ...n }); };
  const close = () => { if (!veil.isConnected) return; veil.classList.add('leave'); document.removeEventListener('keydown', key); setTimeout(() => veil.remove(), 200); onclose?.(); };
  const key = (e) => { if (e.key === 'Escape') close(); };
  const seg = (items, val, on, cls = '') => h(`div.seg${cls ? `.${cls}` : ''}`, { role: 'radiogroup' }, items.map(([v, n]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === val), onclick: () => on(v) }, n)));
  const sw = (label, sub, on, fn) => h('button.switch', { type: 'button', role: 'switch', 'aria-checked': String(!!on), onclick: () => fn(on ? 0 : 1) }, h('span', h('b', label), sub && h('small', sub)), h('i'));
  const block = (title, ...kids) => h('section', h('h3', title), kids);

  function draw(s) {
    const js = JSON.stringify(s) + (app.lands.has(s.c) ? 1 : 0);
    if (js === last) return;
    last = js;
    const c = app.lands.get(s.c), top = body.scrollTop, pr = presetOf(s), hasD = !c || !!c.words.district;
    // Die Vorlagen nennen die Dinge so, wie sie im gewählten Land heißen
    const about = (p) => p.d.replace('Bundesländer', kindName(c, 's', true)).replace('Bezirke, ', hasD ? `${kindName(c, 'd', true)}, ` : '');
    body.replaceChildren(
      h('div.presets', PRESETS.map((p) => h(`button.preset${pr === p.id ? '.on' : ''}`, { type: 'button', 'aria-pressed': String(pr === p.id), onclick: () => set(p.set) }, h('b', p.n), h('small', about(p))))),
      block('Welches Land?', h('div.lands', COUNTRIES.map((o) => h(`button.land${s.c === o.id ? '.on' : ''}`, { type: 'button', 'aria-pressed': String(s.c === o.id), onclick: () => { app.load(o.id).then(() => { last = ''; draw(t.S.set); }).catch(() => {}); set({ c: o.id }); } }, h('span', { html: SHAPES[o.id] || '' }), h('b', o.n))))),
      block('Was wird gesucht?', h('div.kinds', KINDS.filter((k) => k !== 'd' || hasD).map((k) => h(`button.kind${s.k.includes(k) ? '.on' : ''}`, { type: 'button', 'aria-pressed': String(s.k.includes(k)), onclick: () => { const n = s.k.includes(k) ? s.k.filter((q) => q !== k) : KINDS.filter((q) => q === k || s.k.includes(q)); if (n.some((q) => q !== 'd' || hasD)) set({ k: n }); } }, kico(k), h('span', kindName(c, k, true)))))),
      block('Wie schwer?', seg(LEVELS.map((l) => [l[0], l[1]]), s.lv, (v) => set({ lv: v })), h('p.small', LEVELS[s.lv - 1][2] + '.')),
      block('Was zeigt die Karte beim Raten?', h('div.switches',
        sw(kindName(c, 's', true), '', s.st, (v) => set({ st: v })), hasD ? sw(kindName(c, 'd', true), '', s.di, (v) => set({ di: v })) : null,
        sw('Flüsse und Seen', '', s.wa, (v) => set({ wa: v })), sw('Berge', 'Relief wie im Atlas', s.re, (v) => set({ re: v })),
        sw(`${kindName(c, 's')} dazusagen`, 'steht klein am Schild', s.hi, (v) => set({ hi: v })))),
      block('Zeit pro Runde', seg(TIMES.map((v) => [v, v ? `${v}` : 'ohne']), s.t, (v) => set({ t: v })), h('p.small', s.t === 0 ? `Es geht weiter, sobald alle getippt haben.${t.solo ? '' : ' Wer das Spiel leitet, kann Langsame mit „Beeilung!“ antreiben.'}` : s.t <= 15 ? 'Sekunden. So kurz bleibt keine Zeit zum Nachschauen am Zweithandy.' : 'Sekunden.')),
      block('Pausen zwischen den Runden', seg(PAUSES.map((p, i) => [i, p.n]), s.pa || 0, (v) => set({ pa: v })), h('p.small', pauseText(s.pa || 0, t.solo))),
      block('Wie viele Runden?', seg(ROUNDS.map((v) => [v, `${v}`]), s.n, (v) => set({ n: v }))),
      block('Wertung', h('div.radios', [['km', 'Nach Entfernung', 'Im Ort 1000 Punkte, mit jedem Kilometer weniger'], ['sp', 'Mit Tempobonus', 'Wer gut und schnell tippt, bekommt bis zu 200 extra'], ['one', 'Nur der Nächste punktet', 'Ein Punkt pro Runde, wie beim Anruf in der Sendung']].map(([v, n, d]) => h('button.radio', { type: 'button', role: 'radio', 'aria-checked': String(s.sc === v), onclick: () => set({ sc: v }) }, h('i'), h('span', h('b', n), h('small', d)))))),
      block('Wie wird gesteuert?', h('div.radios', [['tap', 'Tippen und ziehen', 'Männchen direkt auf die Karte setzen'], ['pad', 'Hoch, runter, links, rechts', 'Das Männchen läuft per Steuerkreuz, wie früher']].map(([v, n, d]) => h('button.radio', { type: 'button', role: 'radio', 'aria-checked': String(s.ct === v), onclick: () => set({ ct: v }) }, h('i'), h('span', h('b', n), h('small', d)))))));
    body.scrollTop = top;
  }

  const box = h('div.sheet', { role: 'dialog', 'aria-label': 'Einstellungen', tabindex: '-1', 'data-fit': '|r' }, h('div.sheet-head', h('h2', 'Einstellungen'), h('button.btn.second', { type: 'button', onclick: close }, 'Fertig')), body);
  veil.append(box);
  veil.addEventListener('click', (e) => { if (e.target === veil) close(); });
  document.getElementById('ui').append(veil);
  document.addEventListener('keydown', key);
  draw(t.S.set);
  box.focus({ preventScroll: true });
  return { close, update: (S) => draw(S.set) };
}
