// La còpia de seguretat dels rècords. Demana al Worker, de tros en tros, tot
// el que hi ha al KV que no es podria tornar a fer (els rècords, les partides
// del dia, qui hi ha jugat, el palmarès, el concurs de Nadal i el xat) i ho
// desa en un fitxer JSON. La fa GitHub cada nit (.github/workflows/copia.yml)
// i la deixa a la branca «copies» del repositori.
//
//   node scripts/copia-records.mjs copia.json
//
// Per tornar-ho al KV, si mai calgués: scripts/restaura-records.mjs.

import fs from 'fs';
import { fileURLToPath } from 'url';

export const WORKER = 'https://jocs-records.oscarbellosido.workers.dev';

// demana: (camí) => objecte JSON. Així la prova hi pot posar el Worker mateix.
export async function fesCopia(demana) {
  const { quines } = await demana('/copia');
  if (!Array.isArray(quines) || !quines.length) throw new Error('el Worker no sap fer còpies (cal enganxar-hi el nou)');
  const claus = {};
  for (const q of quines) {
    let cursor = null, voltes = 0;
    do {
      const r = await demana('/copia?quines=' + encodeURIComponent(q) + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
      if (!r || typeof r.claus !== 'object') throw new Error('resposta estranya demanant ' + q);
      Object.assign(claus, r.claus);
      cursor = r.cursor;
      if (++voltes > 200) throw new Error('massa trossos a ' + q);
    } while (cursor);
  }
  // ordenades, que d'una nit a l'altra només canviï el que ha canviat de debò
  const ordenades = {};
  for (const k of Object.keys(claus).sort()) ordenades[k] = claus[k];
  return { claus: ordenades, quantes: Object.keys(ordenades).length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const sortida = process.argv[2] || 'copia.json';
  const demana = async cami => {
    for (let intent = 1; ; intent++) {
      try {
        const r = await fetch(WORKER + cami, { headers: { 'User-Agent': 'jocs-copia' } });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return await r.json();
      } catch (e) {
        if (intent >= 4) throw e;
        await new Promise(res => setTimeout(res, 5000 * intent));
      }
    }
  };
  const c = await fesCopia(demana);
  // si de cop en surten molt poques, alguna cosa no va: millor fallar (i que
  // GitHub avisi) que no pas desar una còpia buida a sobre de la bona
  if (c.quantes < 50) throw new Error('només ' + c.quantes + ' claus: no es desa');
  fs.writeFileSync(sortida, JSON.stringify(c.claus, null, 1) + '\n');
  const n = p => Object.keys(c.claus).filter(k => k.startsWith(p)).length;
  console.log(`${c.quantes} claus: ${n('joc:')} taules, ${n('jugat:')} de qui ha jugat, ${n('lliga:') + n('nadal:')} de la lliga i el concurs, ${n('xat')} del xat`);
}
