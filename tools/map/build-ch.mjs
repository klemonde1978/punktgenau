// Baut data/ch.json. Aufruf: node build-ch.mjs
import fs from 'node:fs';
import cfg from './ch.mjs';
import { buildBorders, rings } from './borders.mjs';
import { mapshaperRun, gz } from './lib.mjs';
import { loadGeoPlaces, findSmall, locator } from './places-geo.mjs';
import { grade, report } from './grade.mjs';
import { finish } from './finish.mjs';

const DIR = 'node_modules/swiss-maps/2026';
const inp = Object.fromEntries(['shp', 'dbf', 'shx', 'prj'].map((e) => [`cantons.${e}`, fs.readFileSync(`${DIR}/cantons.${e}`)]));
const raw = JSON.parse((await mapshaperRun('-i cantons.shp -proj wgs84 -o c.json format=geojson precision=0.00001', inp))['c.json'].toString()).features;
const key = (f) => String(f.properties.id ?? f.properties.KTNR);
const feats = raw.map((f) => ({ type: 'Feature', geometry: f.geometry, properties: { d: key(f), s: key(f) } }));
const districts = Object.fromEntries(Object.entries(cfg.states).map(([k, [n]]) => [k, { name: n, city: true }]));
const b = await buildBorders(feats, cfg.proj, { interval: cfg.interval, islands: cfg.islands });
b.countryPolys = rings(b.country[0].a, b.arcs);
const districtAt = locator(feats.map((f) => ({ d: f.properties.d, s: f.properties.s, g: f.geometry })));
console.log('Fläche', b.w, b.h, 'Kantone', b.states.length, 'Teile', b.countryPolys.length);
const rows = loadGeoPlaces(cfg, b, { districtAt, zooms: [10] }).map((r) => ({ ...r, s: r.d.s, d: r.d.d }));
const small = findSmall(cfg.oddPlaces, b);
const places = grade(cfg, rows, small, districtAt);
report(cfg, places, small);
const json = await finish(cfg, b, { places, districts });
fs.writeFileSync('../../data/ch.json', JSON.stringify(json));
console.log('ch.json', JSON.stringify(json).length, 'gz', gz(JSON.stringify(json)));
