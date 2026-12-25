// Ho escriu scripts/versio.mjs: la llista i la versió no s'han de tocar a mà.
const CACHE = 'jocs-v255';
const FILES = {
  '/Jocs/abecedari.html': '2d081e3a169a',
  '/Jocs/amunt.html': '8a6e6eea1d8c',
  '/Jocs/asteroid_belt_joc.html': '897415449f8c',
  '/Jocs/balanca.html': 'ed5e3aec2d41',
  '/Jocs/battlezone.html': 'd7c8efe3dbf9',
  '/Jocs/boles.html': 'db892b269749',
  '/Jocs/botifarra.html': '90e1be86f119',
  '/Jocs/breakout.html': '1088137b3d29',
  '/Jocs/caixa.html': '779c289e1e46',
  '/Jocs/centipede.html': '0a9d1b9b32c7',
  '/Jocs/colles.html': '229902a66e16',
  '/Jocs/comecocos.html': '70562ff5c84d',
  '/Jocs/conquesta.html': '9bfd29e19381',
  '/Jocs/crazy_climber.html': 'dd8b6ffb26bd',
  '/Jocs/dames.html': 'c8b18dab2a33',
  '/Jocs/defender.html': 'ef2ab7f6e0ba',
  '/Jocs/dig_dug.html': '7086e2b252a3',
  '/Jocs/donkey_kong.html': 'fe94a27f6bc2',
  '/Jocs/encreuats.html': '898b16926105',
  '/Jocs/escacs.html': '3791c8f5cafc',
  '/Jocs/estel.html': '07c57e46b35d',
  '/Jocs/fils.html': '1dcd4b4e1f9f',
  '/Jocs/frogger.html': '26dac7cbc725',
  '/Jocs/galaga.html': '7d60502a783d',
  '/Jocs/galaxian.html': '5780759a21f6',
  '/Jocs/garbuix.html': '353fce778816',
  '/Jocs/gofra.html': 'f2ae0c2b71e2',
  '/Jocs/impremta.html': '780923e15820',
  '/Jocs/index.html': '71b9be7f5474',
  '/Jocs/lletres.html': '227da8d293b4',
  '/Jocs/lunar_lander.html': '88e5736f8227',
  '/Jocs/milio.html': '646c71a4bbdb',
  '/Jocs/missile_command.html': '4a83485a8eab',
  '/Jocs/moon_patrol.html': 'c55d8a2f7716',
  '/Jocs/nibbler.html': '44c167cd70e5',
  '/Jocs/paraula.html': '8fc54be2ff7f',
  '/Jocs/penjat.html': '71a3d6cf1230',
  '/Jocs/poble.html': '3537b775f76c',
  '/Jocs/pole_position.html': 'c255a73e106f',
  '/Jocs/pong.html': '51cb44463c82',
  '/Jocs/qbert.html': 'aded7428e013',
  '/Jocs/quadres.html': '7e14fc6fc17b',
  '/Jocs/ram.html': '55c6373b97ca',
  '/Jocs/rotllana.html': '3731287aa356',
  '/Jocs/sindria.html': '3535defa6417',
  '/Jocs/sopa.html': '7c9b9a41469d',
  '/Jocs/space_invaders.html': 'eaffbae47632',
  '/Jocs/tempest.html': '5fc93d9d2c46',
  '/Jocs/temple.html': '6cdc9e00d9f5',
  '/Jocs/tetris.html': 'e8cf79c2e762',
  '/Jocs/track_field.html': 'f9ba0de47183',
  '/Jocs/trencaclosques.html': 'fb93eda628cc',
  '/Jocs/tresor.html': 'ec6e3d73e3c0',
  '/Jocs/xifres.html': 'fd1f3c4ded7c',
  '/Jocs/records.js': 'b0a7f0317b39',
  '/Jocs/manifest.json': '532215aab27c',
  '/Jocs/dades/formes.txt': 'e904e24dbdcd',
  '/Jocs/dades/formes9.txt': '4be62fc2e4b9',
  '/Jocs/dades/paraules.txt': 'f8b51d3c8fd3',
  '/Jocs/thumbs/abecedari.png': '2a17a955725d',
  '/Jocs/thumbs/amunt.png': '263043f6c481',
  '/Jocs/thumbs/asteroids.png': 'b47f69ad9e24',
  '/Jocs/thumbs/balanca.png': 'd55e4c3861a8',
  '/Jocs/thumbs/battlezone.png': '6746abfe8f2e',
  '/Jocs/thumbs/boles.png': '95bb1ca02230',
  '/Jocs/thumbs/botifarra.png': '7ff1bacbe845',
  '/Jocs/thumbs/breakout.png': '0f4149b75d6a',
  '/Jocs/thumbs/caixa.png': '6933c7e78085',
  '/Jocs/thumbs/centipede.png': 'de8dbefc2352',
  '/Jocs/thumbs/colles.png': '2de887c3cd1f',
  '/Jocs/thumbs/comecocos.png': '71140721efa0',
  '/Jocs/thumbs/conquesta.png': '19e7f4a12145',
  '/Jocs/thumbs/crazy_climber.png': 'ed14b362f0ac',
  '/Jocs/thumbs/dames.png': 'e07fd665bf17',
  '/Jocs/thumbs/defender.png': '5061342dc987',
  '/Jocs/thumbs/dig_dug.png': '7125ad89eb20',
  '/Jocs/thumbs/donkey_kong.png': 'f2b204924126',
  '/Jocs/thumbs/encreuats.png': '17aefd47dad7',
  '/Jocs/thumbs/escacs.png': '5e6944231227',
  '/Jocs/thumbs/estel.png': '03297f0724c4',
  '/Jocs/thumbs/fils.png': '5773e4482610',
  '/Jocs/thumbs/frogger.png': '7367bb74cffd',
  '/Jocs/thumbs/galaga.png': '450511f5fdcc',
  '/Jocs/thumbs/galaxian.png': '9eba8883d11f',
  '/Jocs/thumbs/garbuix.png': '7d5598000951',
  '/Jocs/thumbs/gofra.png': '060d04a3aaa0',
  '/Jocs/thumbs/impremta.png': '17475eb344de',
  '/Jocs/thumbs/lletres.png': '7c9575cdd35f',
  '/Jocs/thumbs/lunar_lander.png': '4a1e54a50dbe',
  '/Jocs/thumbs/milio.png': '891494338f2b',
  '/Jocs/thumbs/missile_command.png': 'ceb08f2920f7',
  '/Jocs/thumbs/moon_patrol.png': 'd2933af24994',
  '/Jocs/thumbs/nibbler.png': '391d3dcb1c67',
  '/Jocs/thumbs/paraula.png': '40e149f60a69',
  '/Jocs/thumbs/penjat.png': 'e53fbf39f9da',
  '/Jocs/thumbs/poble.png': 'efcf830a2b60',
  '/Jocs/thumbs/pole_position.png': 'b6864c230218',
  '/Jocs/thumbs/pong.png': 'b4e293002daf',
  '/Jocs/thumbs/qbert.png': '29c7de066ea8',
  '/Jocs/thumbs/quadres.png': 'b28a4a78caaa',
  '/Jocs/thumbs/ram.png': '956e0bb762e5',
  '/Jocs/thumbs/rotllana.png': '84ebaef5ae79',
  '/Jocs/thumbs/sindria.png': '976484122cea',
  '/Jocs/thumbs/sopa.png': 'bd0c05e5168b',
  '/Jocs/thumbs/space_invaders.png': '1ff6a341ddad',
  '/Jocs/thumbs/tempest.png': '4d80a891db98',
  '/Jocs/thumbs/temple.png': 'b0fd880dfb80',
  '/Jocs/thumbs/tetris.png': '64dcf4ca3bff',
  '/Jocs/thumbs/track_field.png': '93bab5ac25f1',
  '/Jocs/thumbs/trencaclosques.png': '6de183b6ad73',
  '/Jocs/thumbs/tresor.png': 'd1c1070f5c64',
  '/Jocs/thumbs/xifres.png': '7d1ec21dbc25',
  '/Jocs/icon-192.png': 'a7c779e59593',
  '/Jocs/icon-512.png': '5c731bca26e0'
};
// ==FI DE LA LLISTA==  (tot el d'aquí sobre ho escriu scripts/versio.mjs)

// Cada fitxer porta la seva empremta: un resum del que hi ha a dins. Quan surt
// una versió nova, el mòbil només baixa els que han canviat; els altres els
// agafa de la còpia que ja té, si l'empremta hi quadra. Abans, cada canvi
// petit eren 3,4 MB per a tothom.
const empremta = async cos => [...new Uint8Array(await crypto.subtle.digest('SHA-256', cos))]
  .slice(0, 6).map(x => x.toString(16).padStart(2, '0')).join('');
const TIPUS = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', json: 'application/json', txt: 'text/plain; charset=utf-8', png: 'image/png', jpg: 'image/jpeg' };
const fesResposta = (cami, cos) => new Response(cos, { headers: { 'content-type': TIPUS[cami.split('.').pop()] || 'application/octet-stream' } });

// Deixa un fitxer a la memòria nova. Primer mira si ja hi és (una instal·lació
// que es va quedar a mitges), després a la memòria de la versió d'abans, i si
// no, el baixa.
async function posa(nova, velles, cami, emp) {
  for (const m of [nova, ...velles]) {
    const v = await m.match(cami);
    if (!v) continue;
    const cos = await v.arrayBuffer();
    if (await empremta(cos) !== emp) continue;
    if (m !== nova) await nova.put(cami, fesResposta(cami, cos));
    return;
  }
  // El "cache: reload" és important: sense ell, el navegador el podria treure
  // de la seva pròpia memòria, o sigui la versió VELLA, i et quedaries amb el
  // joc antic encara que la versió hagués canviat.
  // I si el servidor encara no té el nou a tot arreu (passa uns minuts després
  // de pujar-lo), es demana amb l'empremta a l'adreça, que no el té mai desat.
  let cos;
  for (const u of [cami, cami + '?v=' + emp]) {
    const r = await fetch(u, { cache: 'reload' });
    if (!r.ok) throw new Error(u + ': ' + r.status);
    cos = await r.arrayBuffer();
    if (await empremta(cos) === emp) break;
  }
  await nova.put(cami, fesResposta(cami, cos));
}
const vella = k => k.startsWith('jocs-') && k !== CACHE;
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const nova = await caches.open(CACHE);
    const velles = await Promise.all((await caches.keys()).filter(vella).map(k => caches.open(k)));
    await Promise.all(Object.entries(FILES).map(([cami, emp]) => posa(nova, velles, cami, emp)));
  })());
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(vella).map(k => caches.delete(k)))));
  self.clients.claim();
});

// Les pàgines i el records.js: primer del servidor, que un joc arreglat es
// vegi de seguida. Però si en 3 segons no han arribat SENCERS, la còpia que hi
// ha al mòbil. Abans no hi havia límit: amb la cobertura dolenta (que ni
// respon ni diu que no), la pantalla es quedava en blanc, i sense gens de
// cobertura, en canvi, s'obria a l'instant.
// Després d'una espera així, mig minut sense ni provar-ho: si no, cada pàgina
// tornaria a fer esperar 3 segons.
const LIMIT = 3000, DESCANS = 30000;
let descansaFins = 0;
async function primerServidor(e, cami) {
  const c = await caches.open(CACHE), copia = await c.match(cami);
  if (copia && Date.now() < descansaFins) return copia;
  const servidor = (async () => {
    const r = await fetch(e.request);
    if (!r.ok) {
      // el servidor té un mal dia (o la xarxa de l'hotel hi posa el seu avís)
      if (copia) throw new Error(cami + ': ' + r.status);
      return r;
    }
    const cos = await r.arrayBuffer();
    await c.put(cami, fesResposta(cami, cos));
    return fesResposta(cami, cos);
  })();
  if (!copia) return servidor;             // el primer cop, s'espera el que calgui
  e.waitUntil(servidor.catch(() => { }));  // si arriba tard, serveix per a la propera
  let t;
  const massa = new Promise(ok => { t = setTimeout(() => { descansaFins = Date.now() + DESCANS; ok(copia); }, LIMIT); });
  try { return await Promise.race([servidor, massa]); }
  catch (er) { return copia; }
  finally { clearTimeout(t); }
}

// Els diccionaris, les miniatures, les fotos i les icones: primer la còpia del
// mòbil. Si canvien, canvia la seva empremta i es tornen a baixar amb la
// versió nova. Així el Garbuix no ha d'esperar mai el diccionari.
async function primerCopia(e, cami) {
  const c = await caches.open(CACHE), copia = await c.match(cami);
  if (copia) return copia;
  const r = await fetch(e.request);
  if (r.ok) e.waitUntil(c.put(cami, r.clone()));
  return r;
}

// Els rècords, la lliga i el xat (que són a un altre servidor): sempre de
// debò, i si no hi ha connexió, els últims que es van veure.
async function defora(e) {
  const c = await caches.open(CACHE);
  try {
    const r = await fetch(e.request);
    if (r.ok) e.waitUntil(c.put(e.request, r.clone()));
    return r;
  } catch (er) {
    const copia = await c.match(e.request);
    if (copia) return copia;
    throw er;
  }
}

self.addEventListener('fetch', e => {
  // Enviar una puntuació no passa per aquí: va directa al servidor
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) { if (/^https?:$/.test(u.protocol)) e.respondWith(defora(e)); return; }
  const cami = u.pathname === '/Jocs/' ? '/Jocs/index.html' : u.pathname;
  if (!cami.startsWith('/Jocs/')) return;
  e.respondWith(/\.(html|js|json)$/.test(cami) ? primerServidor(e, cami) : primerCopia(e, cami));
});
