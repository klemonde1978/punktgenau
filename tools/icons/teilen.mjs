// Fotografiert das Vorschaubild, das Messenger zum geteilten Link zeigen, aus dem Spiel selbst: icons/teilen.jpg
// Aufruf: node tools/icons/teilen.mjs   (braucht Playwright und Chrome, Pfade siehe unten)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const PLAYWRIGHT = process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const root = new URL('../../', import.meta.url);
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', woff2: 'font/woff2' };

const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname.slice(1) || 'index.html';
  try { const data = await readFile(new URL(path, root)); res.setHeader('content-type', TYPES[path.split('.').pop()] || 'application/octet-stream'); res.end(data); } catch { res.statusCode = 404; res.end(); }
});
await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });

const { chromium } = createRequire(`${PLAYWRIGHT}/package.json`)(PLAYWRIGHT);
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.punktgenau?.map?.c);
await page.evaluate(async () => {
  const { map, screen } = window.punktgenau, c = map.c;
  const { wordmark, sign, fitSign, pinHtml, colorOf } = await import('/src/ui/parts.js');
  const place = (n) => c.places.findIndex((p) => p.n === n);
  screen.destroy();
  const name = wordmark(), board = document.createElement('div'), ask = document.createElement('div'), plate = sign(c, ['p', place('Hallstatt')]);
  name.style.cssText = 'position:absolute;left:52px;top:42px;margin:0;font-size:118px';
  board.style.cssText = 'position:absolute;left:41px;bottom:38px;zoom:1.35';
  ask.style.cssText = 'margin:0 0 6px 4px;font:700 20px/1.2 var(--body);color:#fff';
  ask.textContent = 'Wo liegt';
  plate.querySelector('.sign-sub')?.remove();
  board.append(ask, plate);
  document.getElementById('ui').replaceChildren(name, board);
  fitSign(plate);
  map.obstacles = [];
  map.setInsets({ t: 40, r: 30, b: 30, l: 326 }, 0);
  map.resetView(0);
  map.setPins(['Gmunden', 'Bludenz', 'Landeck', 'Zell am See', 'Villach', 'Leoben', 'Zwettl', 'Mistelbach', 'Oberwart', 'Wolfsberg'].map((n, f) => {
    const { x, y } = c.places[place(n)];
    return { key: `t${f}`, x, y, html: pinHtml(f), color: colorOf(f), cls: 'locked', z: 0 };
  }));
});
await page.waitForTimeout(1200);
await page.screenshot({ path: new URL('icons/teilen.jpg', root).pathname, type: 'jpeg', quality: 88 });
await browser.close();
server.close();
