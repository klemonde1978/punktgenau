// QR-Code (Byte-Modus, Fehlerkorrektur M, Versionen 1 bis 10) ohne Fremdcode.
const ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];                 // Korrektur-Bytes je Block
const BLK = [0, [1, 16], [1, 28], [1, 44], [2, 32], [2, 43], [4, 27], [4, 31], [2, 38, 2, 39], [3, 36, 2, 37], [4, 43, 1, 44]];
const ALN = [0, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = EXP[i + 255] = x; LOG[x] = i; x = (x << 1) ^ (x & 128 ? 0x11d : 0); }
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function ecc(data, n) {
  let g = [1];
  for (let i = 0; i < n; i++) { const q = new Array(g.length + 1).fill(0); g.forEach((c, j) => { q[j] ^= c; q[j + 1] ^= mul(c, EXP[i]); }); g = q; }
  const r = new Array(n).fill(0);
  for (const b of data) { const f = b ^ r.shift(); r.push(0); for (let j = 0; j < n; j++) r[j] ^= mul(g[j + 1], f); }
  return r;
}

export function qr(text) {
  const bytes = [...new TextEncoder().encode(text)];
  let v = 1, cap = 0;
  for (; v <= 10; v++) { cap = 0; for (let i = 0; i < BLK[v].length; i += 2) cap += BLK[v][i] * BLK[v][i + 1]; if (bytes.length + (v < 10 ? 2 : 3) <= cap) break; }
  if (v > 10) throw new Error('Text zu lang für QR-Code');
  const bits = [];
  const put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >> i) & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, cap * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let p = 0; data.length < cap; p ^= 1) data.push(p ? 17 : 236);
  const blocks = []; let at = 0;
  for (let i = 0; i < BLK[v].length; i += 2) for (let k = 0; k < BLK[v][i]; k++) { blocks.push(data.slice(at, at + BLK[v][i + 1])); at += BLK[v][i + 1]; }
  const ec = blocks.map((b) => ecc(b, ECC[v])), out = [];
  for (let i = 0; i < Math.max(...blocks.map((b) => b.length)); i++) for (const b of blocks) if (i < b.length) out.push(b[i]);
  for (let i = 0; i < ECC[v]; i++) for (const b of ec) out.push(b[i]);

  const N = 17 + 4 * v, m = Array.from({ length: N }, () => new Array(N).fill(null)), fix = Array.from({ length: N }, () => new Array(N).fill(false));
  const set = (x, y, d) => { if (x >= 0 && y >= 0 && x < N && y < N) { m[y][x] = d ? 1 : 0; fix[y][x] = true; } };
  const finder = (x, y) => { for (let j = -1; j <= 7; j++) for (let i = -1; i <= 7; i++) { const q = Math.max(Math.abs(i - 3), Math.abs(j - 3)); set(x + i, y + j, q !== 2 && q !== 4); } };
  finder(0, 0); finder(N - 7, 0); finder(0, N - 7);
  for (let i = 8; i < N - 8; i++) { set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0); }
  for (const y of ALN[v]) for (const x of ALN[v]) if (!((x < 9 && y < 9) || (x < 9 && y > N - 10) || (x > N - 10 && y < 9))) for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) set(x + i, y + j, Math.max(Math.abs(i), Math.abs(j)) !== 1);
  const format = (mask, grid) => {
    let d = mask, r = d; // Stufe M hat die Kennung 00
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >> 9) * 0x537);
    d = ((d << 10) | r) ^ 0x5412;
    const b = (i) => (d >> i) & 1, w = (x, y, q) => { grid[y][x] = q; fix[y][x] = true; };
    for (let i = 0; i <= 5; i++) w(8, i, b(i));
    w(8, 7, b(6)); w(8, 8, b(7)); w(7, 8, b(8));
    for (let i = 9; i < 15; i++) w(14 - i, 8, b(i));
    for (let i = 0; i < 8; i++) w(N - 1 - i, 8, b(i));
    for (let i = 8; i < 15; i++) w(8, N - 15 + i, b(i));
    w(8, N - 8, 1);
  };
  format(0, m);
  if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >> 11) * 0x1f25); const d = (v << 12) | r; for (let i = 0; i < 18; i++) { const a = N - 11 + (i % 3), b = Math.floor(i / 3); set(a, b, (d >> i) & 1); set(b, a, (d >> i) & 1); } }
  let k = 0;
  for (let right = N - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < N; vert++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? N - 1 - vert : vert;
      if (!fix[y][x]) { m[y][x] = k < out.length * 8 ? (out[k >> 3] >> (7 - (k & 7))) & 1 : 0; k++; }
    }
  }
  const MASK = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];
  let best = null, low = Infinity;
  MASK.forEach((f, i) => {
    const g = m.map((row, y) => row.map((c, x) => (fix[y][x] ? c : c ^ (f(x, y) === 0 ? 1 : 0))));
    format(i, g);
    const p = penalty(g, N);
    if (p < low) { low = p; best = g; }
  });
  return best;
}

function penalty(g, N) {
  let p = 0, dark = 0;
  const line = (get) => { let run = 1; const a = []; for (let i = 0; i < N; i++) a.push(get(i)); for (let i = 1; i <= N; i++) { if (i < N && a[i] === a[i - 1]) run++; else { if (run >= 5) p += run - 2; run = 1; } } const s = a.join(''); for (let i = s.indexOf('1011101'); i >= 0; i = s.indexOf('1011101', i + 1)) if (s.slice(Math.max(0, i - 4), i) === '0000' || s.slice(i + 7, i + 11) === '0000') p += 40; };
  for (let i = 0; i < N; i++) { line((k) => g[i][k]); line((k) => g[k][i]); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { dark += g[y][x]; if (x && y && g[y][x] === g[y - 1][x] && g[y][x] === g[y][x - 1] && g[y][x] === g[y - 1][x - 1]) p += 3; }
  return p + Math.floor(Math.abs((dark * 100) / (N * N) - 50) / 5) * 10;
}

export function qrSvg(text) {
  const g = qr(text), N = g.length;
  let d = '';
  g.forEach((row, y) => { for (let x = 0; x < N; x++) if (row[x]) { let w = 1; while (row[x + w]) w++; d += `M${x} ${y}h${w}v1h-${w}z`; x += w; } });
  return `<svg class="qr" viewBox="-2 -2 ${N + 4} ${N + 4}" role="img" aria-label="QR-Code zum Mitspielen" shape-rendering="crispEdges"><path d="${d}" fill="#1e2250"/></svg>`;
}
