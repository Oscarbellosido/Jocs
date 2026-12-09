// L'assaig del final del concurs de Nadal, amb les dades de debò i sense tocar
// res de debò. El dia 25, la primera petició que arribi al Worker tanca el
// concurs per sempre, apunta el guanyador i el bot ho diu al grup; això passa
// una sola vegada i no es pot repetir. Aquí es fa el mateix amb una còpia del
// KV (scripts/copia-records.mjs), un Telegram de mentida i el rellotge posat
// al dia 25, i s'ensenya què passaria.
//
//   node scripts/assaig-nadal.mjs copia.json [dia]      (per defecte, 2026-12-25)

import fs from 'fs';
import worker from '../worker/records.js';

const [fitxer, dia = '2026-12-25'] = process.argv.slice(2);
if (!fitxer) { console.log('Cal dir quina còpia: node scripts/assaig-nadal.mjs copia.json'); process.exit(1); }
const claus = JSON.parse(fs.readFileSync(fitxer, 'utf8'));
const store = new Map(Object.entries(claus).map(([k, { v }]) => [k, v]));
store.set('telegram:xat', '-1');                         // un grup de mentida
let escrites = [];
const RECORDS = {
  get: async k => (store.has(k) ? store.get(k) : null),
  getWithMetadata: async k => ({ value: store.has(k) ? store.get(k) : null, metadata: null }),
  put: async (k, v) => { escrites.push(k); store.set(k, v); },
  delete: async k => { store.delete(k); },
  list: async ({ prefix = '' } = {}) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }),
};
const enviats = [];
globalThis.fetch = async (u, opts) => {
  if (String(u).endsWith('/sendMessage')) enviats.push(JSON.parse(opts.body).text);
  return new Response(JSON.stringify({ ok: true, result: { username: 'bot' } }));
};
const env = { RECORDS, TELEGRAM_TOKEN: '1:assaig', ESPERA_RECLAMA: 0, MEMORIA: 0 };
Date.now = () => Date.parse(dia + 'T09:00:00Z');
const r = await worker.fetch(new Request('https://x.dev/lliga'), env, { waitUntil: p => p });
const l = await r.json();
await new Promise(res => setTimeout(res, 200));

const net = t => t.replace(/<[^>]+>/g, '');
console.log(`ASSAIG DEL ${dia} (la primera visita del dia)\n`);
const final = store.get('nadal:2026:final');
if (!final) console.log('✗ No s\'ha tancat el concurs.');
else {
  const f = JSON.parse(final);
  console.log(`✓ El concurs es tanca i s'apunta: ${f.top.length} a la classificació final.`);
  f.top.forEach((e, i) => console.log(`  ${String(i + 1).padStart(2)}. ${e.n}  ${e.p} punts` + (e.primers ? `  (${e.primers} ${e.primers === 1 ? 'guanyada' : 'guanyades'})` : '')));
}
console.log(`\nLa portada ensenyaria: mode «${l.mode}», ${l.classificacio ? l.classificacio.length : 0} a la classificació.`);
const nadal = enviats.filter(t => /concurs de Nadal/.test(t));
console.log(nadal.length === 1 ? '\n✓ El bot enviaria al grup:\n' : `\n✗ El bot enviaria ${nadal.length} missatges del concurs.\n`);
nadal.forEach(t => console.log(net(t) + '\n'));
// (els jocs nous no són a la còpia, i el bot creuria que tots ho són: no compta)
const altres = enviats.filter(t => !/concurs de Nadal/.test(t) && !t.startsWith('🆕'));
if (altres.length) { console.log('I també, aquell matí:\n'); altres.forEach(t => console.log(net(t) + '\n')); }
console.log('(Res d\'això s\'ha enviat ni escrit enlloc: és una còpia.)');
