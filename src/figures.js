// Die Spielfiguren: zwölf Männchen als SVG, alle aus demselben Baukasten.
// Füße stehen bei (60, 150), gezeichnet wird in einem Feld von 120 x 156.

const INK = '#23264d';
const SKIN = ['#ffd9bd', '#f6c39c', '#e0a273', '#a86f47'];

// Jede Figur: Farbe (Jacke und Kartenfarbe), dunkler Ton, Haut, Haare, Zutaten
export const FIGURES = [
  { id: 'franzl', n: 'Franzl', c: '#1f9d63', d: '#13724a', skin: 0, hair: '#7a4a2b', stache: '#7a4a2b', head: lodenHat, front: scarf('#ffd23f') },
  { id: 'resi', n: 'Resi', c: '#e5383b', d: '#b3232c', skin: 0, hair: '#f0c25a', back: braids('#f0c25a', '#ffffff'), head: skiHelmet, front: zip('#ffffff') },
  { id: 'max', n: 'Max', c: '#f77f21', d: '#c75a0b', skin: 2, hair: '#3a2a20', beard: '#3a2a20', head: climbHelmet, front: rope },
  { id: 'mitzi', n: 'Mitzi', c: '#ec5a9b', d: '#bd3676', skin: 1, hair: '#8a4b2a', back: braids('#8a4b2a', '#ec5a9b'), head: flowerCrown, front: dirndl, lash: 1 },
  { id: 'wolferl', n: 'Wolferl', c: '#7a52cc', d: '#5735a0', skin: 0, hair: '#f4f1ee', back: wigBack, head: wig, front: jabot },
  { id: 'sisi', n: 'Sisi', c: '#14a3a3', d: '#0b7676', skin: 0, hair: '#5a3322', back: longHair('#5a3322'), head: starHair, front: pearls, lash: 1 },
  { id: 'poldl', n: 'Poldl', c: '#4a5070', d: '#2f3450', skin: 1, hair: '#c9c6c4', stache: '#c9c6c4', head: bowler, front: bowtie('#e5383b') },
  { id: 'fanny', n: 'Fanny', c: '#3b82f6', d: '#2359bd', skin: 3, hair: '#2a1c17', back: bun('#2a1c17'), head: chefHat, front: apron, lash: 1 },
  { id: 'hias', n: 'Hias', c: '#f5b700', d: '#c98a00', skin: 1, hair: '#d8843c', beard: '#d8843c', head: strawHat, front: braces('#8a4b2a') },
  { id: 'kramperl', n: 'Kramperl', c: '#9a4a2c', d: '#6c2f1a', skin: 0, face: '#b5593a', hair: '#4a2417', head: horns, front: chain, tongue: 1 },
  { id: 'kapitaen', n: 'Käpt’n', c: '#2b4c9b', d: '#1a3270', skin: 2, hair: '#f4f1ee', beard: '#f4f1ee', head: captain, front: goldButtons },
  { id: 'liesl', n: 'Liesl', c: '#84b921', d: '#5f8a10', skin: 0, face: '#fffaf3', cow: 1, head: cowHead, front: cowbell },
];

const e = (x, y, rx, ry, f, x2 = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}" ${x2}/>`;
const p = (d, f, x2 = '') => `<path d="${d}" fill="${f}" ${x2}/>`;
const l = (d, s, w, x2 = '') => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x2}/>`;

const BODY = 'M60 78C42 78 33 93 30 113C28.500 126 34 131 60 131C86 131 91.500 126 90 113C87 93 78 78 60 78Z';
const HEAD = 'M60 26C41 26 32 39 32 55C32 73 44 84 60 84C76 84 88 73 88 55C88 39 79 26 60 26Z';

let uid = 0;

export function figureSvg(i, { title = '' } = {}) {
  const f = FIGURES[i] || FIGURES[0];
  const k = `f${uid++}`;
  const skin = f.face || SKIN[f.skin];
  const skinD = f.cow ? '#f0c9b8' : shade(skin, -0.12);
  const ctx = { f, k, skin, skinD };
  const back = f.back ? f.back(ctx) : '';
  const head = f.head(ctx);
  const front = f.front(ctx);
  const arm = (side) => {
    const s = side < 0 ? -1 : 1, x = 60 + s * 27;
    return `<g class="arm ${s < 0 ? 'al' : 'ar'}">${l(`M${x - s * 2} 95C${x + s * 6} 100 ${x + s * 8} 107 ${x + s * 7} 113`, f.d, 13)}${l(`M${x - s * 2} 95C${x + s * 5} 100 ${x + s * 7} 106 ${x + s * 6.500} 111`, f.c, 9.500)}<circle cx="${x + s * 7}" cy="118" r="6" fill="${f.cow ? '#5b3a2a' : skin}"/></g>`;
  };
  const legs = `<g class="leg ll"><path d="M43 124h14v16h-14z" fill="${f.cow ? '#fffaf3' : '#5b4032'}"/><path d="M40 142c0-5 4-7 9-7h9v13H42c-1.500 0-2-3-2-6z" fill="${INK}"/></g><g class="leg lr"><path d="M63 124h14v16h-14z" fill="${f.cow ? '#fffaf3' : '#4c3529'}"/><path d="M80 142c0-5-4-7-9-7h-9v13h16c1.500 0 2-3 2-6z" fill="${INK}"/></g>`;
  const body = `<clipPath id="${k}b"><path d="${BODY}"/></clipPath>${p(BODY, f.c)}<g clip-path="url(#${k}b)">${p('M60 74C82 74 96 92 96 136H72C80 118 78 92 60 74Z', f.d, 'opacity=".55"')}${p('M30 122Q60 134 92 121V136H28Z', f.d, 'opacity=".5"')}${e(41, 96, 6, 11, '#fff', 'opacity=".18" transform="rotate(18 41 96)"')}</g>`;
  const eyes = `<g class="eyes">${e(49, 57, 3.300, 4.300, INK)}${e(71, 57, 3.300, 4.300, INK)}<circle cx="50.300" cy="55.400" r="1.300" fill="#fff"/><circle cx="72.300" cy="55.400" r="1.300" fill="#fff"/>${f.lash ? l('M44.500 53.500l-3-1.800M75.500 53.500l3-1.800M45.500 51l-2-2.600M74.500 51l2-2.600', INK, 1.800) : ''}</g>`;
  const brows = f.lash || f.cow ? '' : l('M44.500 48.500q4.500-3 8.500-.8M67 47.700q4-2.200 8.500.8', f.beard || f.stache || f.hair, 2.400);
  const mouth = f.tongue
    ? p('M50 68Q60 77 70 68Q69 77 60 77Q51 77 50 68Z', INK) + p('M57 74q4-2 7 .5l1 9q-4 4-8 0z', '#ff5a6e')
    : f.stache ? l('M55 73.500q5 3.500 10 0', INK, 2.200) + p('M60 66.500c-3-3-9-3-12.500 1.500c-1.500 2-4 2.500-5.500 1.500c1 5 8 6.500 12.500 4c2.500-1.300 4.500-3 5.500-4c1 1 3 2.700 5.500 4c4.500 2.500 11.500 1 12.500-4c-1.500 1-4 .5-5.500-1.500C69 63.500 63 63.500 60 66.500Z', f.stache)
      : f.beard ? '' : l('M52.500 69.500Q60 77 67.500 69.500', INK, 2.600);
  const beard = f.beard ? p('M34 58C34 76 44 89 60 89C76 89 86 76 86 58C82 66 74 66.500 68 65C63 63.700 57 63.700 52 65C46 66.500 38 66 34 58Z', f.beard) + p('M52 70.500Q60 78 68 70.500Q60 73.500 52 70.500Z', '#fff') + p('M52 70.500Q60 78.500 68 70.500', 'none', `stroke="${INK}" stroke-width="1.800" stroke-linecap="round"`) : '';
  const nose = f.cow ? '' : e(60, 63, 4, 3.300, skinD);
  const cheeks = f.cow ? '' : e(42, 65.500, 4.800, 3.200, '#ff7d7d', 'opacity=".42"') + e(78, 65.500, 4.800, 3.200, '#ff7d7d', 'opacity=".42"');
  const ears = f.cow || f.noEars ? '' : `<circle cx="32.500" cy="59" r="5" fill="${skin}"/><circle cx="87.500" cy="59" r="5" fill="${skinD}"/>`;
  const headBase = `${ears}<clipPath id="${k}h"><path d="${HEAD}"/></clipPath>${p(HEAD, skin)}<g clip-path="url(#${k}h)">${p('M60 20C86 20 98 40 92 90H70C88 74 88 40 60 20Z', skinD, 'opacity=".5"')}</g>`;
  // Weißer Rand wie bei einem Sticker: dieselben Umrisse, breit weiß hinterlegt
  const rim = `<g fill="#fff" stroke="#fff" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"><path d="${BODY}"/><path d="${HEAD}"/><path d="M41 126h38v21H41z"/><g class="al"><path d="M35 95C27 100 25 107 26 114" stroke-width="21" fill="none"/><circle cx="26" cy="118" r="6"/></g><g class="ar"><path d="M85 95C93 100 95 107 94 114" stroke-width="21" fill="none"/><circle cx="94" cy="118" r="6"/></g>${head.rim || ''}${back.rim || ''}</g>`;
  return `<svg class="figsvg" viewBox="0 0 120 156" ${title ? `role="img" aria-label="${title}"` : 'aria-hidden="true"'} focusable="false"><g class="whole">${rim}${back.art || ''}${legs}<g class="torso">${arm(-1)}${arm(1)}${body}${front}</g><g class="hd">${headBase}${head.under || ''}${cheeks}${beard}${nose}${mouth}${brows}${eyes}${head.art}</g></g></svg>`;
}

function shade(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(a < 0 ? v * (1 + a) : v + (255 - v) * a))));
  return `rgb(${ch.join(',')})`;
}

// ---- Kopfbedeckungen: {art, rim, under} ----
function lodenHat() {
  const crown = 'M37 36C36 22 41 12 50 9C55 7.500 57 11 60 11C63 11 66 7 71 9C80 12 84 23 83 36Z';
  const brim = 'M22 38C30 30 90 30 98 38C101 41 97 44.500 92 43.500C74 39.500 46 39.500 28 43.500C23 44.500 19 41 22 38Z';
  const brush = 'M81 31C80 18 84 6 92 -3C96 -1 101 3 102 8C98 16 92 25 87 32Z';
  return {
    rim: `<path d="${crown}"/><path d="${brim}"/><path d="${brush}"/>`,
    art: p(brush, '#4a3022') + p('M92 -3C96 -1 101 3 102 8C99 7 91 2 90.500 -1Z', '#fff5df') + l('M84 28C86 18 89 9 94 1M86.500 30C90 21 94 13 99 7', '#6b4a36', 1.500)
      + p(crown, '#2c7a52') + p('M60 11C63 11 66 7 71 9C80 12 84 23 83 36H66C70 26 68 16 60 11Z', '#1d5c3c') + l('M50 10.500C54 16 58 18 60 18C63 18 67 15 70 10.500', '#1d5c3c', 2.400)
      + p('M36.500 36C37 32 37.200 30 37.200 29C48 26 72 26 82.800 29C82.800 31 83 33 83.200 36C70 32.500 50 32.500 36.500 36Z', '#ffd23f') + l('M37.500 32.500C50 29.500 70 29.500 82.500 32.500', '#c98a00', 1.300)
      + p(brim, '#2c7a52') + p('M60 32.200C78 32.400 93 34 98 38C101 41 97 44.500 92 43.500C82 41.300 71 40.500 60 40.500Z', '#1d5c3c', 'opacity=".7"'),
  };
}
function skiHelmet({ f }) {
  const s = 'M30 50C27 26 40 12 60 12C80 12 93 26 90 50C88 45 80 42.500 60 42.500C40 42.500 32 45 30 50Z';
  return {
    rim: `<path d="${s}"/><path d="M28 48h8v18h-8zM84 48h8v18h-8z"/>`,
    art: p('M29 45h9v20q-8 1-9-6z', '#2b2f52') + p('M91 45h-9v20q8 1 9-6z', '#1f2240') + p(s, '#ffffff') + p('M60 12C80 12 93 26 90 50C88 45 80 42.500 72 42.500C76 30 72 18 60 12Z', '#dfe3f2') + p('M53 12.600h14l2 30h-18z', f.c)
      + p('M33 29C40 24 80 24 87 29C89.500 34 89 39 87.500 41.500C84 45 70 40.500 60 40.500C50 40.500 36 45 32.500 41.500C31 39 30.500 34 33 29Z', '#2b2f52') + p('M37 30.500C44 27 76 27 83 30.500C84.500 33.500 84.300 36.500 83.500 38C78 39.500 70 36.500 60 36.500C50 36.500 42 39.500 36.500 38C35.700 36.500 35.500 33.500 37 30.500Z', '#ff9f45') + p('M42 30.500q8-2.200 14-2.200l-5 8.400q-6 .4-11 1.400z', '#ffe2a8', 'opacity=".85"'),
  };
}
function climbHelmet() {
  const s = 'M30 45C27 24 41 9 60 9C79 9 93 24 90 45C82 39 72 38 60 38C48 38 38 39 30 45Z';
  return {
    rim: `<path d="${s}"/>`,
    art: p('M31 42C31 58 38 68 44 74M89 42C89 58 82 68 76 74', 'none', `stroke="${INK}" stroke-width="2.400" stroke-linecap="round"`)
      + p(s, '#2ec4b6') + p('M60 9C79 9 93 24 90 45C84 40.500 78 39 70 38.300C76 26 72 14 60 9Z', '#1a9488') + l('M46 16C42 22 41 28 41.500 33M60 12.500V32M74 16C78 22 79 28 78.500 33', '#0e6b62', 2.600)
      + p('M52 30h16v9.500q-8 2-16 0z', INK) + `<circle cx="60" cy="34.800" r="5" fill="#fff6c9"/><circle cx="60" cy="34.800" r="2.800" fill="#ffd23f"/>`,
  };
}
function flowerCrown({ f }) {
  const hair = 'M31 56C27 30 42 17 60 17C78 17 93 30 89 56C86 44 80 38 71 36C64 41 45 42 37 40C33 45 32 50 31 56Z';
  const flower = (x, y, r, c, m = '#ffd23f') => [0, 72, 144, 216, 288].map((a) => { const t = (a * Math.PI) / 180; return `<circle cx="${(x + Math.sin(t) * r).toFixed(1)}" cy="${(y - Math.cos(t) * r).toFixed(1)}" r="${(r * 0.72).toFixed(1)}" fill="${c}"/>`; }).join('') + `<circle cx="${x}" cy="${y}" r="${(r * 0.62).toFixed(1)}" fill="${m}"/>`;
  return {
    rim: `<path d="${hair}"/><circle cx="60" cy="18" r="8"/><circle cx="43" cy="22" r="7"/><circle cx="77" cy="22" r="7"/>`,
    art: p(hair, f.hair) + p('M71 36C80 38 86 44 89 56C93 34 82 18 62 17C76 22 78 30 71 36Z', shade(f.hair, -0.2))
      + l('M34 31C42 20 78 20 86 31', '#3f8f4f', 5) + p('M35 33q-5 0-6 5q5 0 6-5zM85 33q5 0 6 5q-5 0-6-5zM51 18q-1-5-6-6q0 5 6 6zM69 18q1-5 6-6q0 5-6 6z', '#5fb36c')
      + flower(60, 19.500, 5.400, '#fff') + flower(44, 23.500, 4.600, f.c) + flower(76, 23.500, 4.600, f.c) + flower(34, 33, 3.400, '#fff') + flower(86, 33, 3.400, '#fff'),
  };
}
function wigBack() { return { rim: '<path d="M30 60h60v20H30z"/>', art: p('M28 54C26 66 28 76 33 82C40 78 40 64 40 58ZM92 54C94 66 92 76 87 82C80 78 80 64 80 58Z', '#dcd6d6') }; }
function wig() {
  const s = 'M29 56C22 34 38 10 60 10C82 10 98 34 91 56C89 47 85 42 79 40C74 34 67 31 60 31C53 31 46 34 41 40C35 42 31 47 29 56Z';
  const curl = (x, y) => `<circle cx="${x}" cy="${y}" r="6.200" fill="#f7f4f2"/><path d="M${x + 3} ${y}a3 3 0 1 0-3 3" fill="none" stroke="#c9c0c2" stroke-width="1.800" stroke-linecap="round"/>`;
  return {
    rim: `<path d="${s}"/><circle cx="29" cy="56" r="6"/><circle cx="91" cy="56" r="6"/><circle cx="30" cy="67" r="6"/><circle cx="90" cy="67" r="6"/><path d="M88 15C82 8 80 6 79 10C78 15 82 18 88 15ZM88 15C95 9 99 8 99 12C99 17 94 19 88 15Z" stroke-width="7"/>`,
    art: p(s, '#f7f4f2') + p('M60 10C82 10 98 34 91 56C89 47 85 42 79 40C80 28 74 16 60 10Z', '#dcd6d6') + l('M45 34C44 26 50 18 58 15M38 41C35 32 38 23 44 17', '#d3cbcc', 2) + curl(29, 57) + curl(91, 57) + curl(31, 68) + curl(89, 68)
      + p('M88 15C82 8 80 6 79 10C78 15 82 18 88 15ZM88 15C95 9 99 8 99 12C99 17 94 19 88 15Z', '#23264d') + '<circle cx="88" cy="15" r="2.800" fill="#454a7c"/>',
  };
}
function starHair({ f }) {
  const s = 'M30 60C24 32 40 14 60 14C80 14 96 32 90 60C88 48 82 40 73 36C69 33 64 31 60 28C56 31 51 33 47 36C38 40 32 48 30 60Z';
  const star = (x, y, r) => { let d = ''; for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, q = i % 2 ? r * 0.38 : r; d += `${i ? 'L' : 'M'}${(x + Math.sin(a) * q).toFixed(1)} ${(y - Math.cos(a) * q).toFixed(1)}`; } return p(`${d}Z`, '#fff') + `<circle cx="${x}" cy="${y}" r="${(r * 0.26).toFixed(1)}" fill="#ffd23f"/>`; };
  return {
    rim: `<path d="${s}"/>`,
    art: p(s, f.hair) + p('M60 14C80 14 96 32 90 60C88 48 82 40 73 36C74 26 70 18 60 14Z', shade(f.hair, -0.25)) + l('M44 34C44 27 50 20 57 17M76 34C76 27 71 20 65 17', shade(f.hair, 0.18), 1.800)
      + star(42, 27, 5.600) + star(60, 19.500, 6.400) + star(78, 27, 5.600) + star(32, 42, 4.400) + star(88, 42, 4.400),
  };
}
function bowler() {
  const crown = 'M36 38C34 18 44 8 60 8C76 8 86 18 84 38Z', brim = 'M24 36C28 32 34 35 38 36.500C52 40 68 40 82 36.500C86 35 92 32 96 36C98 40 88 46 60 46C32 46 22 40 24 36Z';
  return {
    rim: `<path d="${crown}"/><path d="${brim}"/>`, under: p('M31 50C31 58 32 64 35 68C38 64 37 54 38 47ZM89 50C89 58 88 64 85 68C82 64 83 54 82 47Z', '#c9c6c4'),
    art: p(crown, '#3a3f63') + p('M60 8C76 8 86 18 84 38L68 40C76 28 72 14 60 8Z', '#282c4a') + e(49, 19, 4, 7, '#fff', 'opacity=".16" transform="rotate(24 49 19)"') + p('M36 38C35.600 34 35.600 32 35.800 29.500C50 34 70 34 84.200 29.500C84.400 32 84.400 34 84 38C70 42 50 42 36 38Z', '#e5383b') + p(brim, '#3a3f63') + p('M60 46C88 46 98 40 96 36C92 32 86 35 82 36.500C75 38.300 67 39.200 60 39.200Z', '#282c4a', 'opacity=".75"'),
  };
}
function bun(c) { return () => ({ rim: '', art: `<circle cx="88" cy="42" r="8" fill="${c}"/>` }); }
function chefHat() {
  const puff = 'M38 34C26 34 24 18 36 15C38 3 54 0 60 7C66 0 82 3 84 15C96 18 94 34 82 34Z', band = 'M36 31h48v12q-24-5-48 0z';
  return {
    rim: `<path d="${puff}"/><path d="${band}"/>`, under: p('M31 56C29 46 33 40 38 38H82C87 40 91 46 89 56C86 50 84 46 82 44H38C36 46 34 50 31 56Z', '#2a1c17'),
    art: p(puff, '#fff') + p('M60 7C66 0 82 3 84 15C96 18 94 34 82 34H70C80 26 74 12 60 7Z', '#e3e7f5') + l('M47 32C46 26 47 20 49 16M60 32V15M73 32C74 26 73 20 71 16', '#cdd3e8', 2) + p(band, '#fff') + p('M60 38.400q12 .2 24 4.600V31H64z', '#e3e7f5') + l('M37 40.500q23-4.800 46 0', '#3b82f6', 2.200),
  };
}
function strawHat() {
  const crown = 'M38 33C37 18 45 9 60 9C75 9 83 18 82 33Z', brim = 'M16 38C24 28 40 30 60 30C80 30 96 28 104 38C100 44 84 41 60 41C36 41 20 44 16 38Z';
  return {
    rim: `<path d="${crown}"/><path d="${brim}"/>`,
    art: p(crown, '#f6d67a') + p('M60 9C75 9 83 18 82 33H70C75 24 71 14 60 9Z', '#dfb44f') + l('M42 20h36M40 25.500h40M48 13.500h24', '#dfb44f', 1.500) + p('M38 33C37.700 30 37.800 28.500 38 27h44c.2 1.500.3 3 0 6z', '#e5383b') + p(brim, '#f6d67a') + p('M60 30C80 30 96 28 104 38C100 44 84 41 60 41Z', '#dfb44f', 'opacity=".75"') + l('M24 37.500C36 34 84 34 96 37.500', '#cf9f3a', 1.400)
      + l('M70 71l17 6', '#dfb44f', 2.200) + p('M86 74l8 1-6 5z', '#f6d67a'),
  };
}
function horns({ f }) {
  const hL = 'M38 30C28 27 20 18 21 4C27 14 36 17 46 21Z', hR = 'M82 30C92 27 100 18 99 4C93 14 84 17 74 21Z';
  const fur = 'M30 60C24 44 28 28 38 24L42 29L46 19L52 25L58 15L63 24L70 18L74 27L81 23C92 28 96 44 90 60C88 52 85 46 80 43L74 47L67 41L60 46L53 41L46 47L40 43C35 46 32 52 30 60Z';
  return {
    rim: `<path d="${hL}"/><path d="${hR}"/><path d="${fur}"/>`,
    art: p(hL, '#e9dcc3') + p(hR, '#d3c2a2') + l('M27 14l5-3M31 20l5-5M93 14l-5-3M89 20l-5-5', '#b39d78', 1.800) + p(fur, f.hair) + p('M63 24L70 18L74 27L81 23C92 28 96 44 90 60C88 52 85 46 80 43L74 47L67 41C70 36 68 28 63 24Z', '#33180f'),
  };
}
function captain() {
  const top = 'M28 27C30 13 44 9 60 9C76 9 90 13 92 27C90 33 80 33 60 33C40 33 30 33 28 27Z', band = 'M34 30h52v9q-26-5-52 0z', peak = 'M36 39Q60 32 84 39Q80 48 60 46.500Q40 48 36 39Z';
  return {
    rim: `<path d="${top}"/><path d="${band}"/><path d="${peak}"/>`, under: p('M31 58C30 50 33 42 37 39H83C87 42 90 50 89 58C86 52 85 48 83 46H37C35 48 34 52 31 58Z', '#f4f1ee'),
    art: p(top, '#fff') + p('M60 9C76 9 90 13 92 27C90 33 80 33 70 33C78 24 74 13 60 9Z', '#dfe5f4') + p(band, '#23326e') + l('M35 37q25-5 50 0', '#ffd23f', 1.800) + p(peak, '#1a2350') + `<circle cx="60" cy="27" r="6.400" fill="#ffd23f"/>` + l('M60 23v7.500M57 25.500h6M56.500 28.500q3.500 3.500 7 0', '#23326e', 1.500),
  };
}
function cowHead() {
  return {
    rim: '<path d="M32 40C20 34 14 38 12 46C20 54 28 52 34 48ZM88 40C100 34 106 38 108 46C100 54 92 52 86 48Z"/><path d="M40 28C34 22 33 14 36 9C41 16 46 19 50 22ZM80 28C86 22 87 14 84 9C79 16 74 19 70 22Z"/><path d="M34 66C34 82 46 90 60 90C74 90 86 82 86 66Z"/>',
    art: p('M34 40C22 34 15 38 13 46C20 53 28 52 35 48Z', '#8a5a3c') + p('M86 40C98 34 105 38 107 46C100 53 92 52 85 48Z', '#6f4630') + p('M20 44q6-4 12-1q-5 5-12 1zM100 44q-6-4-12-1q5 5 12 1z', '#ffb9a8')
      + p('M41 29C35 22 34 15 36 10C41 17 46 19 50 23Z', '#efe3c6') + p('M79 29C85 22 86 15 84 10C79 17 74 19 70 23Z', '#d9c8a2')
      + p('M32.500 50C33 36 42 27 54 26C58 36 56 50 44 60C38 62 33 58 32.500 50Z', '#8a5a3c', 'opacity=".95"') + p('M88 58C87 66 84 71 80 74C74 70 76 60 88 58Z', '#8a5a3c')
      + e(49, 55, 4.800, 6, '#fff') + e(49, 56, 3.300, 4.300, INK) + '<circle cx="50.300" cy="54.400" r="1.300" fill="#fff"/>'
      + e(60, 75, 24, 13.500, '#ffc2b0') + p('M60 61.500C74 61.500 84 67 84 75C84 83 74 88.500 60 88.500C74 84 76 68 60 61.500Z', '#f5a48f', 'opacity=".7"') + e(51, 72.500, 2.800, 3.600, '#b9604e') + e(69, 72.500, 2.800, 3.600, '#b9604e') + l('M53 81q7 4.500 14 0', '#8a3f31', 2.200)
      + p('M54 27q-3-9 6-13q8 5 5 13q-5 3-11 0z', '#6f4630') + daisy(84, 33, 4.600),
  };
}
function daisy(x, y, r) { return [0, 60, 120, 180, 240, 300].map((a) => { const t = (a * Math.PI) / 180; return `<circle cx="${(x + Math.sin(t) * r).toFixed(1)}" cy="${(y - Math.cos(t) * r).toFixed(1)}" r="${(r * 0.6).toFixed(1)}" fill="#fff"/>`; }).join('') + `<circle cx="${x}" cy="${y}" r="${(r * 0.62).toFixed(1)}" fill="#ffd23f"/>`; }

// ---- hinter dem Kopf ----
function braids(c, bow) {
  return () => {
    const one = (s) => { const x = 60 + s * 31; return [0, 1, 2, 3].map((i) => `<ellipse cx="${x + s * (i * 1.200)}" cy="${68 + i * 9}" rx="${6.600 - i * 0.700}" ry="6.200" fill="${i % 2 ? shade(c, -0.12) : c}"/>`).join('') + `<circle cx="${x + s * 4.600}" cy="102.500" r="3.200" fill="${bow}"/><ellipse cx="${x + s * 5}" cy="107" rx="3.600" ry="4.600" fill="${c}"/>`; };
    return { rim: '<path d="M29 66l-4 38M91 66l4 38" stroke-width="20" fill="none"/>', art: one(-1) + one(1) };
  };
}
function longHair(c) { return () => { const d = 'M30 46C20 70 22 100 28 116C36 122 44 112 44 96V60H76V96C76 112 84 122 92 116C98 100 100 70 90 46Z'; return { rim: `<path d="${d}"/>`, art: p(d, c) + p('M76 60V96C76 112 84 122 92 116C98 100 100 70 90 46L80 50Z', shade(c, -0.22)) }; }; }

// ---- auf dem Bauch ----
function scarf(c) { return ({ f }) => l('M60 92V128', f.d, 2) + p('M44 82C50 89 70 89 76 82C78 86 77 90 74 92C66 97 54 97 46 92C43 90 42 86 44 82Z', c) + p('M66 91l9 13q-6 4-11 1l-4-12z', '#e0a800') + `<circle cx="60" cy="105" r="2.600" fill="#f3e3c3"/><circle cx="60" cy="116" r="2.600" fill="#f3e3c3"/>`; }
function zip(c) { return ({ f }) => l('M60 86V130', c, 2.400) + p('M34 104C42 108 78 108 86 104L87.500 111C78 115.500 42 115.500 32.500 111Z', c) + p('M42 82Q60 92 78 82L76 90Q60 98 44 90Z', f.d); }
function rope({ f }) { return l('M60 90V130', f.d, 2) + l('M36 92L82 122', '#ffe9b8', 5.500) + l('M36 92L82 122', '#3b82f6', 5.500, 'stroke-dasharray="1 9"') + `<circle cx="78" cy="118" r="5" fill="none" stroke="#dfe3f2" stroke-width="2.600"/>`; }
function dirndl({ f }) { return p('M42 82C48 92 72 92 78 82L74 100H46Z', '#fff') + p('M46 98h28l-2-8q-12 6-24 0z', '#3a2a55') + l('M54 96l12 0M55 92.500l10 0', '#ffd23f', 1.500) + p('M46 100C42 112 40 124 40 130Q60 133 80 130C80 124 78 112 74 100Z', '#ffe3ef') + l('M46 101h28', f.d, 3.600) + p('M72 101l6 8M72 101l1 10', 'none', `stroke="${f.d}" stroke-width="2.600" stroke-linecap="round"`); }
function jabot({ f }) { return p('M60 84C50 84 48 92 53 95C47 97 48 104 54 104C52 109 57 113 60 110C63 113 68 109 66 104C72 104 73 97 67 95C72 92 70 84 60 84Z', '#fff') + l('M55 95q5 3 10 0M56 104q4 2.500 8 0', '#cfd3e6', 1.600) + l('M43 90C40 104 39 118 39 129M77 90C80 104 81 118 81 129', '#ffd23f', 2.200) + `<circle cx="48" cy="116" r="2" fill="#ffd23f"/><circle cx="72" cy="116" r="2" fill="#ffd23f"/>${l('M60 112V130', f.d, 2)}`; }
function pearls({ f }) { const o = []; for (let i = 0; i < 9; i++) { const t = (i / 8 - 0.5) * 2; o.push(`<circle cx="${(60 + t * 16).toFixed(1)}" cy="${(92 - t * t * 7).toFixed(1)}" r="2.300" fill="#fff"/>`); } return p('M46 104h28l3 26q-17 3-34 0z', f.d, 'opacity=".35"') + p('M44 100q16 8 32 0l1 5q-17 8-34 0z', '#ffd23f') + o.join('') + `<circle cx="60" cy="98" r="3.200" fill="#ffd23f"/>`; }
function bowtie(c) { return ({ f }) => p('M50 84h20l-10 34z', '#fff') + l('M60 104V130', f.d, 2) + p('M60 90L49 84.500V96.500ZM60 90L71 84.500V96.500Z', c) + `<circle cx="60" cy="90.500" r="3" fill="#b3232c"/><path d="M70 106h10" stroke="#ffd23f" stroke-width="1.800" stroke-linecap="round"/><circle cx="60" cy="112" r="2" fill="#f3e3c3"/><circle cx="60" cy="121" r="2" fill="#f3e3c3"/>`; }
function apron() { return p('M46 90h28v10c4 8 6 18 6 30q-20 3-40 0c0-12 2-22 6-30z', '#fff') + l('M47 90l-5-8M73 90l5-8M44 103h-9M76 103h9', '#fff', 2.600) + p('M51 110h18v8q-9 5-18 0z', '#dfe7fb') + p('M54 97q6 4 12 0', 'none', 'stroke="#3b82f6" stroke-width="2" stroke-linecap="round"'); }
function braces(c) { return ({ f }) => l('M44 84L48 118M76 84L72 118', c, 4.600) + p('M31 116C44 121 76 121 89 116C91 127 86 131 60 131C34 131 29 127 31 116Z', c) + l('M47 101h26', c, 4) + p('M60 97.500l3.500 3.500-3.500 3.500-3.500-3.500z', '#fff') + `<circle cx="60" cy="90" r="2" fill="${f.d}"/>`; }
function chain({ f }) { return p('M36 94l5 6 4-6 5 7 5-6 5 7 5-7 5 6 5-7 4 6 5-6', 'none', `stroke="${f.d}" stroke-width="2.600" stroke-linejoin="round" stroke-linecap="round"`) + l('M36 108C48 116 72 116 84 108', '#8d93a8', 5) + l('M36 108C48 116 72 116 84 108', '#d5d9e8', 5, 'stroke-dasharray="1 7"') + p('M54 113h12l3 12h-18z', '#ffd23f') + `<circle cx="60" cy="126" r="2.600" fill="#c98a00"/>`; }
function goldButtons({ f }) { return p('M50 84L60 100L70 84Q60 90 50 84Z', '#fff') + p('M60 98l3 3-1.500 10-1.500 2-1.500-2-1.500-10z', f.d) + ['50', '70'].map((x) => [104, 113, 122].map((y) => `<circle cx="${x}" cy="${y}" r="2.500" fill="#ffd23f"/>`).join('')).join('') + l('M27 108l9 3M93 108l-9 3', '#ffd23f', 2); }
function cowbell() { return e(60, 120, 15, 10, '#fff', 'opacity=".9"') + p('M41 88C50 96 70 96 79 88L79 95C70 102 50 102 41 95Z', '#c0392b') + p('M53 97h14l4 16q-11 4-22 0z', '#ffd23f') + p('M60 97h7l4 16q-5 2-11 2z', '#e0a800') + `<circle cx="60" cy="117" r="3" fill="#a87400"/><path d="M55.500 97.500q4.500-6 9 0" fill="none" stroke="#a87400" stroke-width="2"/>`; }
