// Fa el PDF del diploma del concurs de Nadal (A4), a partir de
// scripts/diploma-nadal.html. Les inicials del guanyador hi surten en gros,
// com al joc.
//
//   node scripts/diploma-nadal.mjs sortida.pdf                    en blanc, per escriure-hi a mà
//   node scripts/diploma-nadal.mjs sortida.pdf ASR 912            amb les inicials i els punts
//   node scripts/diploma-nadal.mjs sortida.pdf --copia copia.json  el guanyador de la còpia de la nit
//
// La còpia de cada nit és a la branca copies (git show origin/copies:copia.json).
// El resultat final hi és des de la del 26 de desembre: el Worker tanca el
// concurs el dia 25, amb la primera visita (nadal:<any>:final).

import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const ARREL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const sortida = args[0] || 'diploma-nadal.pdf';
let ini = args[1], punts = args[2];
if (ini === '--copia') {
  const c = JSON.parse(readFileSync(args[2], 'utf8')), d = c.dades || c;
  const clau = Object.keys(d).filter(k => /^nadal:\d+:final$/.test(k)).sort().pop();
  if (!clau) { console.error('A la còpia encara no hi ha el resultat final del concurs (surt a la del 26 de desembre).'); process.exit(1); }
  let v = d[clau]; if (v && v.v) v = JSON.parse(v.v);
  const top = v.top || [];
  if (!top.length) { console.error('El concurs no té cap jugador.'); process.exit(1); }
  ini = top[0].n; punts = String(top[0].p);
  const empat = top.filter(e => e.p === top[0].p);
  console.log('guanyador: ' + ini + ' amb ' + punts + ' punts' + (empat.length > 1 ? ' (EMPAT amb ' + empat.slice(1).map(e => e.n).join(', ') + ': cal fer-ne un per a cadascun)' : ''));
}
const q = new URLSearchParams();
if (ini) q.set('ini', ini); if (punts) q.set('punts', punts);
const b = await chromium.launch();
const p = await b.newPage();
await p.goto('file://' + resolve(ARREL, 'scripts/diploma-nadal.html') + '#' + q.toString());
await p.evaluate(() => document.fonts.ready);
await p.pdf({ path: sortida, format: 'A4', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
if (sortida.endsWith('.pdf')) {
  await p.setViewportSize({ width: 794, height: 1123 });
  await p.emulateMedia({ media: 'print' });
  await p.screenshot({ path: sortida.replace(/\.pdf$/, '.png'), fullPage: true });
}
await b.close();
console.log('fet:', sortida);
