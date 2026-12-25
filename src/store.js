// Kleiner Speicher am Gerät. Fehlt er (privates Fenster), wird nur nichts gemerkt.
const area = (kind) => { try { const s = window[kind]; s.setItem('pg:t', '1'); s.removeItem('pg:t'); return s; } catch { return null; } };
const L = area('localStorage'), T = area('sessionStorage');
const read = (s, k, d) => { try { const v = s?.getItem(`pg:${k}`); return v == null ? d : JSON.parse(v); } catch { return d; } };
const write = (s, k, v) => { try { if (v === undefined) s?.removeItem(`pg:${k}`); else s?.setItem(`pg:${k}`, JSON.stringify(v)); } catch { /* voll oder gesperrt */ } };
export const store = {
  get: (k, d) => read(L, k, d), set: (k, v) => write(L, k, v),
  tab: (k, d) => read(T, k, d), setTab: (k, v) => write(T, k, v),
};
