// Passen Dateien, Speicherliste und Vorlade-Liste zusammen? Sind die Länderdaten in Ordnung?
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { decode, inPolys } from '../src/geo.js';
import { pool, KINDS } from '../src/game.js';

const root = new URL('../', import.meta.url);
const read = (f) => readFile(new URL(f, root), 'utf8');
const list = async (dir) => (await readdir(new URL(dir, root), { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => `${e.parentPath}/${e.name}`.split(new URL(root).pathname)[1].replace(/\/+/g, '/'));

test('Der Speicher für unterwegs kennt jede Datei und nur vorhandene', async () => {
  const sw = await read('sw.js'), files = [...sw.match(/const FILES = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((f) => f !== './');
  const real = ['index.html', 'styles.css', 'manifest.webmanifest', ...(await Promise.all(['fonts', 'icons', 'data', 'src'].map(list))).flat()].filter((f) => /\.(html|css|js|json|webp|png|svg|woff2|webmanifest)$/.test(f));
  assert.deepEqual([...files].sort(), real.sort());
});

test('Alle Module werden vorgeladen, alle Verweise zeigen auf Dateien', async () => {
  const html = await read('index.html'), pre = [...html.matchAll(/modulepreload" href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...pre, 'src/main.js'].sort(), (await list('src')).filter((f) => f.endsWith('.js')).sort());
  for (const [, f] of html.matchAll(/(?:href|src)="([^"]+)"/g)) await read(f);
  for (const { src } of JSON.parse(await read('manifest.webmanifest')).icons) await read(src);
  for (const [, f] of (await read('styles.css')).matchAll(/url\(([^)]+)\)/g)) await read(f);
});

for (const id of ['at', 'de', 'ch']) test(`Länderdaten ${id}: jede Art hat genug Ziele, alle liegen im Land`, async () => {
  const c = decode(JSON.parse(await read(`data/${id}.json`)));
  for (const k of KINDS) for (const lv of [1, 2, 3, 4]) {
    if (k === 'd' && !c.words.district) continue;
    const n = pool(c, k, lv).length;
    assert.ok(n >= (k === 's' ? 9 : 5), `${id} ${k} Stufe ${lv}: nur ${n}`);
  }
  assert.ok(pool(c, 'p', 5).length > 40);
  const out = c.places.filter((o) => !inPolys(o.x, o.y, c.outline));
  assert.ok(out.length <= c.places.length * 0.004, `außerhalb: ${out.map((o) => o.n)}`);
  for (const l of [c.places, c.districts, c.states, c.rivers, c.lakes, c.peaks]) for (const o of l) assert.ok(o.n && !/[<>&]|undefined|null/.test(o.n), o.n);
});
