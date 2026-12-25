// La versió de l'app. S'ha de passar després de cada canvi, just abans del
// commit:
//
//   node scripts/versio.mjs
//
// Escriu al sw.js la llista dels fitxers que es desen al mòbil, cadascun amb
// la seva empremta (un resum del que hi ha a dins), i puja el número de versió
// (jocs-vN). Amb l'empremta, el mòbil sap quins han canviat i només baixa
// aquells. La llista surt del disc: un joc nou s'hi posa sol, amb la seva
// miniatura.
//
//   node scripts/versio.mjs --mira     només diu si el sw.js està al dia

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const ARREL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// el que no s'ha de desar: la versió antiga d'un joc, que no s'enllaça enlloc
const FORA = new Set(['asteroid_belt.html']);

export function fitxers(arrel = ARREL) {
  const de = (dir, bo) => fs.readdirSync(path.join(arrel, dir)).filter(f => bo.test(f) && !FORA.has(f)).sort().map(f => (dir ? dir + '/' : '') + f);
  return [...de('', /\.html$/), 'records.js', 'manifest.json', ...de('dades', /^[a-z0-9]+\.txt$/), ...de('thumbs', /\.png$/), ...de('', /^icon-\d+\.png$/)];
}
export const empremta = cos => crypto.createHash('sha256').update(cos).digest('hex').slice(0, 12);
export function llista(arrel = ARREL) {
  return Object.fromEntries(fitxers(arrel).map(f => ['/Jocs/' + f, empremta(fs.readFileSync(path.join(arrel, f)))]));
}
// el que hi ha escrit ara mateix al sw.js: { versio, llista, resta }
export function delSw(text) {
  const fi = text.indexOf('// ==FI DE LA LLISTA==');
  if (fi < 0) throw new Error('el sw.js no té la marca del final de la llista');
  const cap = text.slice(0, fi);
  return { versio: +cap.match(/jocs-v(\d+)/)[1],
    llista: Object.fromEntries([...cap.matchAll(/'(\/Jocs\/[^']+)': '([0-9a-f]{12})'/g)].map(m => [m[1], m[2]])), resta: text.slice(fi) };
}

export const fesSw = (versio, nova, resta) => `// Ho escriu scripts/versio.mjs: la llista i la versió no s'han de tocar a mà.
const CACHE = 'jocs-v${versio}';
const FILES = {
${Object.entries(nova).map(([k, h]) => `  '${k}': '${h}'`).join(',\n')}
};
` + resta;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const f = path.join(ARREL, 'sw.js'), ara = delSw(fs.readFileSync(f, 'utf8')), nova = llista();
  const canviats = Object.keys(nova).filter(k => ara.llista[k] !== nova[k]), trets = Object.keys(ara.llista).filter(k => !(k in nova));
  if (process.argv.includes('--mira')) {
    console.log(canviats.length || trets.length ? 'sw.js NO està al dia: ' + [...canviats, ...trets.map(k => k + ' (ja no hi és)')].join(', ') : 'sw.js al dia (jocs-v' + ara.versio + ')');
    process.exit(canviats.length || trets.length ? 1 : 0);
  }
  // Es puja encara que no hagi canviat cap fitxer: pot haver canviat el sw.js mateix
  const v = ara.versio + 1;
  fs.writeFileSync(f, fesSw(v, nova, ara.resta));
  const mida = canviats.reduce((s, k) => s + fs.statSync(path.join(ARREL, k.slice(6))).size, 0);
  console.log(`jocs-v${v}: ${canviats.length} fitxers nous o canviats (${(mida / 1e6).toFixed(2)} MB sense comprimir)` + (canviats.length && canviats.length < 25 ? ': ' + canviats.map(k => k.slice(6)).join(', ') : '') + (trets.length ? ' · ja no hi són: ' + trets.join(', ') : ''));
}
