// Spielt auf der veröffentlichten Seite ein kurzes Spiel mit vielen Geräten durch, jedes mit
// eigener Verbindung. Zeigt, ob Seite und Vermittler wirklich funktionieren.
// Aufruf: node tools/live.mjs [Adresse] [Handys]   (braucht Playwright und Chrome, Pfade siehe unten)
import { createRequire } from 'node:module';

const PLAYWRIGHT = process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const url = new URL(process.argv[2] || 'https://klemonde1978.github.io/punktgenau/'), count = Number(process.argv[3] || 4), ROUNDS = 3;

const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const t0 = Date.now(), log = [];
const say = (...a) => { log.push(`${((Date.now() - t0) / 1000).toFixed(1).padStart(5)} s ${a.join(' ')}`); console.log(log.at(-1)); };
const { chromium } = createRequire(`${PLAYWRIGHT}/package.json`)(PLAYWRIGHT);
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const faults = [];

async function device(name, size, to) {
  const page = await (await browser.newContext({ viewport: size, locale: 'de-AT' })).newPage(), from = Date.now();
  page.on('pageerror', (e) => faults.push(`${name}: ${e.message}`));
  await page.goto(to.href, { timeout: 30000 });
  await page.waitForFunction(() => window.punktgenau?.screen, null, { timeout: 20000 });
  page.loaded = Date.now() - from;
  return page;
}
const all = (pages, f, arg, ms = 15000) => Promise.all(pages.map((p) => p.waitForFunction(f, arg, { timeout: ms, polling: 50 })));
const links = (page) => page.evaluate(() => window.punktgenau.table.o.net.links.map((l) => `${new URL(l.o.url).hostname} ${l.up ? 'verbunden' : 'getrennt'}`).join(', '));

let error = null;
try {
  const tv = await device('Fernseher', { width: 1280, height: 720 }, url);
  await tv.click('text=Dieses Gerät ist der Fernseher');
  const from = Date.now();
  await all([tv], () => window.punktgenau.table?.S && window.punktgenau.table.o.net.ready, null, 25000);
  const joined = Date.now() - from;
  const code = await tv.evaluate(() => window.punktgenau.table.o.code), invite = new URL(url);
  invite.hash = code;
  say(`Raum ${code} ist offen. Seite geladen in ${tv.loaded} ms, verbunden nach weiteren ${joined} ms.`);

  const phones = await Promise.all(Array.from({ length: count }, async (_, i) => {
    const page = await device(`Handy ${i + 1}`, { width: 390, height: 760 }, invite);
    await page.fill('#name', `Handy ${i + 1}`);
    await page.click('button.primary');
    return page;
  }));
  const pages = [tv, ...phones];
  await all(pages, (n) => window.punktgenau.table?.S?.pl.length === n, count, 30000);
  await wait(3000);
  say(`Alle ${count} Handys sind im Raum. Leitungen am Fernseher: ${await links(tv)}. Am letzten Handy: ${await links(phones.at(-1))}.`);

  let boss = null;
  for (const p of phones) if (await p.evaluate(() => window.punktgenau.table.room.boss)) boss = p;
  const trips = [];
  for (const t of [20, 30, 20, 30, 20]) {
    const from = Date.now();
    await boss.evaluate((v) => window.punktgenau.table.room.ask('set', { t: v }), t);
    await all(pages, (v) => window.punktgenau.table.S.set.t === v, t);
    trips.push(Date.now() - from);
    await wait(400);
  }
  say(`Eine Änderung ist auf allen Geräten nach ${trips.sort((a, b) => a - b)[2]} ms (langsamste ${trips.at(-1)} ms).`);

  await boss.evaluate((n) => { const { room } = window.punktgenau.table; room.ask('set', { n, k: ['p', 'r', 'd'] }); room.ask('start'); }, ROUNDS);
  for (let r = 0; r < ROUNDS; r++) {
    await all(pages, (n) => window.punktgenau.table.S.r === n && window.punktgenau.table.room.phase() === 'guess', r, 20000);
    await Promise.all(phones.map(async (p, i) => {
      await wait(300 + i * 150);
      await p.evaluate((n) => { const { view } = window.punktgenau.table, { c, map } = view, g = [Math.round(c.w * (0.35 + 0.05 * n)), Math.round(c.h * (0.4 + 0.03 * ((n * 3) % 7)))]; map.guess = g; view.onPick(g, 'jump'); view.lock(); }, i);
    }));
    await all(pages, () => window.punktgenau.table.S.ph === 'show', null, 30000);
    const states = new Set(await Promise.all(pages.map((p) => p.evaluate(() => JSON.stringify([window.punktgenau.table.S.q, window.punktgenau.table.S.gs])))));
    const tips = await tv.evaluate(() => window.punktgenau.table.S.gs[window.punktgenau.table.S.r].filter(Boolean).length);
    if (states.size !== 1 || tips !== count) throw new Error(`Runde ${r + 1}: ${tips} von ${count} Tipps, ${states.size} verschiedene Stände`);
    say(`Runde ${r + 1}: alle ${tips} Tipps da, überall derselbe Stand.`);
    await wait(800);
    await boss.evaluate(() => { const { room } = window.punktgenau.table; room.ask('next', room.key); });
  }
  await all(pages, () => window.punktgenau.table.S.ph === 'end', null, 20000);
  say(`Siegerehrung auf allen Geräten. Leitungen am Fernseher: ${await links(tv)}.`);
} catch (e) { error = e; }
if (faults.length) say('Fehler auf den Seiten:', faults.join(' | '));
if (error) say('Abgebrochen:', error.message.split('\n')[0]);
await browser.close();
const bad = !!error || faults.length > 0;
// Bei GitHub Actions steht das Ergebnis damit gleich oben auf der Seite des Laufs
if (process.env.GITHUB_ACTIONS) console.log(`::${bad ? 'error' : 'notice'} title=Online-Spiel::${log.join('%0A')}`);
process.exitCode = bad ? 1 : 0;
