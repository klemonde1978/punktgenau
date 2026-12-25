// Eine Partie ist ein Tag: Der Himmel wandert vom Morgen bis in die Nacht.
export const MOODS = [
  { n: 'Morgen', a: '#5b8ed4', b: '#ffd9c4', sun: '#ffc93c', land: '#f7f2f1', land2: '#e3dce9', edge: '#8c88b6', star: 0, moon: 0 },
  { n: 'Vormittag', a: '#7b83c3', b: '#b1b8e1', sun: '#ffd83f', land: '#f2f3f8', land2: '#d9dcea', edge: '#7b82b6', star: 0, moon: 0 },
  { n: 'Nachmittag', a: '#2b8ddb', b: '#b0e3f8', sun: '#ffe04a', land: '#f5f7f9', land2: '#dce5ee', edge: '#5b91bf', star: 0, moon: 0 },
  { n: 'Abend', a: '#43378d', b: '#f79370', sun: '#ff9a4a', land: '#f9eeea', land2: '#e5d2de', edge: '#8b5b95', star: 0.15, moon: 0 },
  { n: 'Nacht', a: '#0f1238', b: '#3d4498', sun: '#f6f3ff', land: '#dde2f5', land2: '#b9c0e3', edge: '#2b3073', star: 1, moon: 1 },
];
export const CLASSIC = 0.25;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => `#${hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;

export function moodAt(t) {
  const p = Math.max(0, Math.min(1, t)) * (MOODS.length - 1), i = Math.min(MOODS.length - 2, Math.floor(p)), f = p - i, A = MOODS[i], B = MOODS[i + 1], o = { n: (f < 0.5 ? A : B).n };
  for (const k of ['a', 'b', 'sun', 'land', 'land2', 'edge']) o[k] = mix(A[k], B[k], f);
  o.star = A.star + (B.star - A.star) * f; o.moon = f > 0.5 ? B.moon : A.moon;
  return o;
}

export class Sky {
  constructor(el, map) { this.el = el; this.map = map; this.t = -1; }

  set(t) {
    if (t === this.t) return;
    this.t = t;
    const m = moodAt(t), s = document.documentElement.style;
    s.setProperty('--sky-a', m.a); s.setProperty('--sky-b', m.b); s.setProperty('--sun', m.sun); s.setProperty('--star', m.star);
    document.documentElement.classList.toggle('night', m.moon > 0.5);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', m.a);
    this.mood = m;
    this.map.setTheme({ land: m.land, land2: m.land2, edge: m.edge, line: '#23274f', glow: '#ffffff', glowA: m.moon ? 0.62 : 0.96 });
  }
}
