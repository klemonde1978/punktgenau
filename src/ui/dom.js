// Winzige Helfer für das DOM, Zeichen und Dialoge.
export function h(tag, props, ...kids) {
  const [name, ...cls] = tag.split('.'), el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
    else if (k in el && !k.startsWith('aria') && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
function add(el, kids) { for (const k of kids) { if (k == null || k === false) continue; if (Array.isArray(k)) add(el, k); else el.append(k); } }

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const I = {
  sound: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>',
  mute: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM16 9.500l5 5M21 9.500l-5 5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  share: '<path d="M12 15V4M8 7.500L12 3.500l4 4M6 12H5v8h14v-8h-1"/>',
  qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.500v2.500H14zM17.500 17.500H20V20h-2.500zM20 14v0M14 20v0"/>',
  tv: '<path d="M3.500 5.500h17v11h-17zM8 20h8"/>',
  gear: '<path d="M5 7h7M17 7h2M5 12h2M12 12h7M5 17h9M19 17h0"/><circle cx="14.500" cy="7" r="2.200"/><circle cx="9.500" cy="12" r="2.200"/><circle cx="16.500" cy="17" r="2.200"/>',
  left: '<path d="M14.500 5l-7 7 7 7"/>', right: '<path d="M9.500 5l7 7-7 7"/>', up: '<path d="M5 14.500l7-7 7 7"/>', down: '<path d="M5 9.500l7 7 7-7"/>',
  check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>',
  whole: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  copy: '<path d="M9 9h10v11H9zM5 15V4h10"/>',
  bot: '<path d="M5 9h14v9H5zM12 9V5.500M9 13v1M15 13v1M10 18v2.500M14 18v2.500"/><circle cx="12" cy="4.500" r="1"/>',
  crown: '<path d="M4 17.500L3 8l5 3.500L12 5l4 6.500L21 8l-1 9.500z"/>',
  door: '<path d="M14 4H6v16h8M11 12h10M17.500 8.500L21 12l-3.500 3.500"/>',
  help: '<path d="M9 9.500a3 3 0 1 1 4.300 2.700c-.9.500-1.300 1-1.300 2.100M12 17.500v0"/><circle cx="12" cy="12" r="9"/>',
  eye: '<path d="M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.600"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  off: '<path d="M4 4l16 16M5 12.500a10 10 0 0 1 4-2.500M19 12.500a10 10 0 0 0-5.200-2.700M8.500 16a5 5 0 0 1 5-1.200M12 19.500v0"/>',
};
export const icon = (n, cls = '') => { const t = document.createElement('template'); t.innerHTML = `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${I[n]}</svg>`; return t.content.firstChild; };

export function btn(cls, label, onclick, ic, props = {}) { return h(`button.btn.${cls}`, { type: 'button', onclick, ...props }, ic && icon(ic), label && h('span', label)); }
export function iconBtn(ic, label, onclick, cls = '') { return h(`button.round${cls ? `.${cls}` : ''}`, { type: 'button', 'aria-label': label, title: label, onclick }, icon(ic)); }

let toastT = 0;
export function toast(text, ms = 3200) {
  let el = document.getElementById('toast');
  if (!el) { el = h('div', { id: 'toast', role: 'status' }); document.body.append(el); }
  el.textContent = text; el.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), ms);
}

// Dialog: unten am Handy, mittig am großen Schirm
export function sheet(title, body, { cls = '', onclose } = {}) {
  const before = document.activeElement;
  const close = () => { if (!root.isConnected) return; root.classList.add('leave'); document.removeEventListener('keydown', key); setTimeout(() => root.remove(), 200); before?.focus?.({ preventScroll: true }); onclose?.(); };
  const key = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    if (e.key === 'Tab') { const f = [...box.querySelectorAll('button,input,a[href],[tabindex="0"]')].filter((x) => !x.disabled && x.offsetParent); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } }
  };
  const box = h(`div.sheet${cls ? `.${cls}` : ''}`, { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' }, h('div.sheet-head', h('h2', title), iconBtn('close', 'Schließen', () => close())), h('div.sheet-body.scroll', { tabindex: '0' }, body));
  const root = h('div.veil', { onclick: (e) => { if (e.target === root) close(); } }, box);
  document.body.append(root);
  document.addEventListener('keydown', key);
  box.focus({ preventScroll: true });
  return { close, box };
}

export const say = (text) => { const el = document.getElementById('live'); if (el && el.textContent !== text) el.textContent = text; };
