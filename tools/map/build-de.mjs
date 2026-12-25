// Baut data/de.json. Aufruf: node build-de.mjs
import fs from 'node:fs';
import cfg from './de.mjs';
import { buildBorders, rings } from './borders.mjs';
import { readJson, gz } from './lib.mjs';
import { loadGeoPlaces, findSmall, locator } from './places-geo.mjs';
import { grade, report } from './grade.mjs';
import { finish } from './finish.mjs';

const SRC = process.env.MAP_SRC || new URL('./quellen', import.meta.url).pathname;
const kr = readJson(`${SRC}/kreisgrenzen/data/kreise.geojson`).features;
const feats = kr.map((f) => ({ type: 'Feature', geometry: f.geometry, properties: { d: f.properties.id, s: f.properties.bl } }));
const districts = Object.fromEntries(kr.map((f) => [f.properties.id, { name: f.properties.name, city: /stadt/i.test(f.properties.bez) }]));
const b = await buildBorders(feats, cfg.proj, { interval: cfg.interval, islands: cfg.islands });
b.countryPolys = rings(b.country[0].a, b.arcs);
const districtAt = locator(kr.map((f) => ({ d: f.properties.id, s: f.properties.bl, g: f.geometry })));
console.log('Fläche', b.w, b.h, 'Kreise', b.districts.length, 'Länder', b.states.length);
const rows = loadGeoPlaces(cfg, b, { districtAt, zooms: [9] }).map((r) => ({ ...r, s: r.d.s, d: r.d.d }));
const small = findSmall(cfg.oddPlaces, b);
const places = grade(cfg, rows, small, districtAt);
report(cfg, places, small);
const json = await finish(cfg, b, { places, districts });
fs.writeFileSync('../../data/de.json', JSON.stringify(json));
console.log('de.json', JSON.stringify(json).length, 'gz', gz(JSON.stringify(json)));
