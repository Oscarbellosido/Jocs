// Fa el PDF del diploma del concurs de Nadal (A4), a partir de
// scripts/diploma-nadal.html.
//
//   node scripts/diploma-nadal.mjs sortida.pdf                       la ratlla en blanc, per escriure-hi a mà
//   node scripts/diploma-nadal.mjs sortida.pdf "Nom i cognom" ABC 912  amb el nom, les inicials i els punts

import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const ARREL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [sortida = 'diploma-nadal.pdf', nom, ini, punts] = process.argv.slice(2);
const q = new URLSearchParams();
if (nom) q.set('nom', nom); if (ini) q.set('ini', ini); if (punts) q.set('punts', punts);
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
