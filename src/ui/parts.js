// Bausteine: Schriftzug, Schilder, Köpfe, Kennzeichen
import { h, esc, icon } from './dom.js';
import { FIGURES, figureSvg } from '../figures.js';
import { item } from '../game.js';
import { KIND, kindName, hintFor } from '../text.js';

export const wordmark = (cls = '') => h(`div.wordmark${cls ? `.${cls}` : ''}`, { role: 'img', 'aria-label': 'Punktgenau' }, h('span', { 'aria-hidden': 'true' }, 'punkt'), h('span', { 'aria-hidden': 'true' }, 'genau'));

export const colorOf = (f) => FIGURES[f]?.c || '#888888';
export const figName = (f) => FIGURES[f]?.n || '';

const cacheHead = new Map();
export function headSvg(f) {
  if (!cacheHead.has(f)) cacheHead.set(f, figureSvg(f).replace('viewBox="0 0 120 156"', 'viewBox="14 -4 92 96"').replace('class="figsvg"', 'class="headsvg"'));
  return cacheHead.get(f);
}
export const head = (f, cls = '') => h(`span.head${cls ? `.${cls}` : ''}`, { style: { '--c': colorOf(f) }, html: headSvg(f), 'aria-hidden': 'true' });
export const figure = (f, cls = '') => h(`span.fig${cls ? `.${cls}` : ''}`, { html: figureSvg(f), 'aria-hidden': 'true' });

export function pinHtml(f, { name = '', extra = '' } = {}) {
  return `<i class="dot"></i><div class="body">${figureSvg(f)}</div>${name ? `<b class="tag">${esc(name)}</b>` : ''}${extra}`;
}

const cross = '<svg class="gipfel" viewBox="0 0 24 40" aria-hidden="true"><path d="M12 2v32M5 10h14M8 16.500h8" stroke="#fff" stroke-width="8" stroke-linecap="round"/><path d="M2 38q10-9 20 0z" fill="#8f93a8" stroke="#fff" stroke-width="3" stroke-linejoin="round" paint-order="stroke"/><path d="M12 3v32M5 10h14M8 16.500h8" stroke="#7a4a2b" stroke-width="3.600" stroke-linecap="round"/></svg>';
export function targetHtml(c, q) {
  const n = esc(item(c, q).n);
  return q[0] === 'm' ? `<div class="mark mountain"><i class="post"></i>${cross}<b>${n}</b></div>` : `<div class="mark ${q[0]}"><i class="ring"></i><i class="post"></i><b>${n}</b></div>`;
}

// Das Schild mit dem gesuchten Namen: Ortstafel, Wanderwegweiser oder Gewässertafel
export function sign(c, q, { hint = false, sub = '' } = {}) {
  const o = item(c, q), k = q[0], type = { p: 'ort', d: 'ort', s: 'ort', r: 'wasser', l: 'wasser', m: 'berg' }[k];
  const small = k === 'p' ? '' : kindName(c, k), help = hint ? hintFor(c, q) : '';
  const name = h('b.sign-name', o.n);
  const el = h(`div.sign.${type}`, h('div.sign-face', small && h('span.sign-kind', small), name, k === 'r' || k === 'l' ? h('i.wave', { html: '<svg viewBox="0 0 120 8" preserveAspectRatio="none" aria-hidden="true"><path d="M0 4q5-4 10 0t10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0 10 0" fill="none" stroke="currentColor" stroke-width="2"/></svg>' }) : null, h('span.sign-sub', sub || help)));
  el.dataset.len = o.n.length > 22 ? 'xl' : o.n.length > 15 ? 'l' : o.n.length > 10 ? 'm' : 's';
  return el;
}

// Name so groß wie möglich, höchstens zwei Zeilen
export function fitSign(el) {
  const n = el?.querySelector('.sign-name');
  if (!n || !el.isConnected) return;
  n.style.fontSize = '';
  const max = parseFloat(getComputedStyle(n).fontSize), box = n.parentElement;
  for (let s = max; s > max * 0.42; s -= max * 0.045) {
    n.style.fontSize = `${s}px`;
    if (n.scrollWidth <= box.clientWidth - 1 && n.offsetHeight <= max * 1.98) break;
  }
}

const BAND = { at: 'A', de: 'D', ch: 'CH' };
export function plate(code, c = 'at') {
  return h(`div.plate.${c}`, { role: 'img', 'aria-label': `Raumcode ${code.split('').join(' ')}` }, h('span.band', { 'aria-hidden': 'true' }, BAND[c] || 'A'), h('span.code', { 'aria-hidden': 'true' }, code));
}

export const chip = (text, ic) => h('span.chip', ic && icon(ic), text);
export { KIND };
