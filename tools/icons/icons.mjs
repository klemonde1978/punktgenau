// Zeichnet das App-Symbol aus Umriss und Figur und schreibt icons/icon.svg sowie die PNG-Größen.
// Aufruf: node tools/icons/icons.mjs   (braucht Playwright und Chrome, Pfade siehe unten)
import { writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { figureSvg } from '../../src/figures.js';
import { SHAPES } from '../../src/shapes.js';

const PLAYWRIGHT = process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const out = new URL('../../icons/', import.meta.url).pathname;

const path = SHAPES.at.match(/ d="([^"]+)"/)[1];
const inner = (svg) => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');

function draw({ round = 0, zoom = 1 }) {
  const land = `translate(${256 - 50.4 * 4.7 * zoom} ${256 - 6 * zoom}) scale(${4.7 * zoom})`;
  const fig = `translate(${256 - 60 * 2.36 * zoom} ${256 + 152 * zoom - 150 * 2.36 * zoom}) scale(${2.36 * zoom})`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a73bd"/><stop offset="1" stop-color="#b4bbe6"/></linearGradient><filter id="g" x="-30%" y="-40%" width="160%" height="180%"><feGaussianBlur stdDeviation="3.6"/></filter></defs>`
    + `<rect width="512" height="512" rx="${round}" fill="url(#h)"/>`
    + `<g transform="${land}"><path d="${path}" fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round" filter="url(#g)"/><path d="${path}" transform="translate(0 2.4)" fill="#6d74ab"/><path d="${path}" fill="#eef0f8" stroke="#23274f" stroke-width="1.1" stroke-linejoin="round"/></g>`
    + `<ellipse cx="256" cy="${256 + 149 * zoom}" rx="${62 * zoom}" ry="${15 * zoom}" fill="#181b46" opacity=".32"/>`
    + `<g transform="${fig}">${inner(figureSvg(0))}</g></svg>`;
}

const svg = draw({ round: 112 });
await writeFile(`${out}icon.svg`, svg);
const { chromium } = createRequire(`${PLAYWRIGHT}/package.json`)(PLAYWRIGHT);
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const shoot = async (name, size, markup) => {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${markup}`);
  await page.screenshot({ path: `${out}${name}.png`, omitBackground: true });
  await page.close();
};
await shoot('icon-180', 180, draw({}));
await shoot('icon-192', 192, svg);
await shoot('icon-512', 512, svg);
await shoot('icon-maske-512', 512, draw({ zoom: 0.8 }));
await browser.close();
