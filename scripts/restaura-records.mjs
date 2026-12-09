// Torna al KV de Cloudflare una còpia feta amb scripts/copia-records.mjs.
// Només per a una emergència: si els rècords s'han esborrat.
//
//   node scripts/restaura-records.mjs copia.json              (només diu què faria)
//   CF_COMPTE=... CF_ESPAI=... CF_CLAU=... node scripts/restaura-records.mjs copia.json --de-debo
//
// CF_COMPTE és l'identificador del compte de Cloudflare, CF_ESPAI el de l'espai
// KV «jocs-records-kv» i CF_CLAU una clau de l'API amb permís per escriure al
// KV. Compte: cada clau escrita és una escriptura, i el pla gratuït en deixa
// 1.000 al dia. Les partides del dia caduquen als 60 dies com abans, i les que
// ja haurien caducat no es tornen a posar.

import fs from 'fs';
import { fileURLToPath } from 'url';

export function perEscriure(claus, araSegons = Math.floor(Date.now() / 1000)) {
  const out = [];
  for (const [key, { v, fi }] of Object.entries(claus)) {
    if (fi && fi < araSegons + 120) continue;       // ja ha caducat, o és a punt
    out.push(fi ? { key, value: v, expiration: fi } : { key, value: v });
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [fitxer, deDebo] = [process.argv[2], process.argv.includes('--de-debo')];
  if (!fitxer) { console.log('Cal dir quin fitxer: node scripts/restaura-records.mjs copia.json'); process.exit(1); }
  const llista = perEscriure(JSON.parse(fs.readFileSync(fitxer, 'utf8')));
  console.log(`${llista.length} claus per tornar al KV (${llista.length} escriptures; el pla gratuït en deixa 1.000 al dia).`);
  if (!deDebo) { console.log('No s\'ha escrit res: afegeix --de-debo per fer-ho.'); process.exit(0); }
  const { CF_COMPTE, CF_ESPAI, CF_CLAU } = process.env;
  if (!CF_COMPTE || !CF_ESPAI || !CF_CLAU) { console.log('Calen CF_COMPTE, CF_ESPAI i CF_CLAU.'); process.exit(1); }
  for (let i = 0; i < llista.length; i += 1000) {
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${CF_COMPTE}/storage/kv/namespaces/${CF_ESPAI}/bulk`, {
      method: 'PUT', headers: { Authorization: 'Bearer ' + CF_CLAU, 'Content-Type': 'application/json' },
      body: JSON.stringify(llista.slice(i, i + 1000)) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.success) { console.log('Ha fallat:', r.status, JSON.stringify(d.errors || d)); process.exit(1); }
    console.log(`escrites ${Math.min(i + 1000, llista.length)} de ${llista.length}`);
  }
}
