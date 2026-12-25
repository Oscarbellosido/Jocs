// Comprova que els jocs s'obrin amb la cobertura dolenta i que cada versió nova
// només baixi el que ha canviat (sw.js). Fa servir el sw.js de debò, amb una
// web de mentida que es pot alentir, penjar o tallar:
//
// - amb connexió, les pàgines venen del servidor (un joc arreglat es veu de
//   seguida) i les puntuacions no passen pel sw.js
// - si el servidor no respon, o el joc s'atura a mig arribar, als 3 segons surt
//   la còpia del mòbil, i les pàgines següents, a l'instant
// - sense connexió, a l'instant
// - una versió nova baixa només els fitxers canviats, també venint del sw.js
//   d'abans (el que ho baixava tot), i encara que es talli a mitges
// - el sw.js està al dia: totes les empremtes hi quadren
//
//   node scripts/prova-cobertura.mjs

import http from 'http';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { fitxers, empremta, llista, delSw, fesSw } from './versio.mjs';

const ARREL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TIPUS = { html: 'text/html; charset=utf-8', js: 'text/javascript', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', txt: 'text/plain; charset=utf-8' };
const espera = ms => new Promise(ok => setTimeout(ok, ms));
let malament = 0;
const linies = [];
const diu = (be, text) => { if (!be) malament++; linies.push(`${be ? '✓' : '✗'} ${text}`); };
const escolta = s => new Promise(ok => s.listen(0, () => ok(s.address().port)));

// ---------- el sw.js, al dia ----------
const SW = delSw(fs.readFileSync(path.join(ARREL, 'sw.js'), 'utf8')), ARA = llista();
const mal = [...Object.keys(ARA).filter(k => SW.llista[k] !== ARA[k]), ...Object.keys(SW.llista).filter(k => !ARA[k])];
diu(!mal.length, `el sw.js (jocs-v${SW.versio}) està al dia: ${Object.keys(ARA).length} fitxers amb la seva empremta` + (mal.length ? '. Falta passar scripts/versio.mjs: ' + mal.slice(0, 6).join(', ') : ''));
const portada = fs.readFileSync(path.join(ARREL, 'index.html'), 'utf8');
const enllacats = [...new Set([...portada.matchAll(/href="([a-z_]+\.html)"/g)].map(m => '/Jocs/' + m[1])), ...new Set([...portada.matchAll(/src="(thumbs\/[a-z_]+\.png)"/g)].map(m => '/Jocs/' + m[1]))];
diu(enllacats.length > 100 && enllacats.every(k => ARA[k]), `hi ha tots els jocs i les miniatures de la portada (${enllacats.length})`);

const b = await chromium.launch();
// El sw.js d'abans: ho baixava tot a cada versió, i sense cap límit d'espera
const VELL = (v, fs2) => `const CACHE='jocs-v${v}';const FILES=${JSON.stringify(['/Jocs/', ...fs2])};
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(u=>new Request(u,{cache:'reload'})))));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(k=>k.put(e.request,c));return r}).catch(()=>caches.match(e.request)))});`;

async function mon({ vell = false } = {}) {
  // penja: ni respon ni falla · mig: envia mitja pàgina i s'atura · mort: sense connexió
  const penjades = new Set();
  const x = { penja: false, mig: false, mort: false, versio: 500, vell, canvis: new Map(), endarrerits: new Map(), demanats: [], bytes: 0, posts: [], tallaAls: 0 };
  const api = http.createServer((q, r) => {
    if (x.mort) return r.destroy();
    let cos = ''; q.on('data', d => cos += d).on('end', () => {
      if (x.penja) return;
      if (q.method === 'POST') x.posts.push(q.url);
      r.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' });
      r.end(q.method === 'POST' ? '{"ok":true,"posicio":1,"top":[]}' : /^\/records\/tetris/.test(q.url) ? '[{"n":"ANA","p":777}]' : /^\/records\//.test(q.url) ? '[]' : '{}');
    });
  });
  const portApi = await escolta(api);
  const cosDe = k => x.canvis.get(k) || (k === '/Jocs/records.js'
    ? Buffer.from(fs.readFileSync(path.join(ARREL, 'records.js'), 'utf8').replace('https://jocs-records.oscarbellosido.workers.dev', 'http://localhost:' + portApi))
    : fs.readFileSync(path.join(ARREL, k.slice(6))));
  x.canvia = (f, afegit) => x.canvis.set('/Jocs/' + f, Buffer.concat([cosDe('/Jocs/' + f), Buffer.from(afegit)]));
  const web = http.createServer((q, r) => {
    const [cami, cua] = decodeURIComponent(q.url).split('?'), k = cami === '/Jocs/' ? '/Jocs/index.html' : cami;
    if (x.mort) return r.destroy();
    if (x.penja) return penjades.add(q.socket);
    if (k === '/Jocs/sw.js') {
      r.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'max-age=0' });
      return r.end(x.vell ? VELL(x.versio, Object.keys(ARA)) : fesSw(x.versio, Object.fromEntries(Object.keys(ARA).map(f => [f, empremta(cosDe(f))])), SW.resta.replace('DESCANS = 30000', 'DESCANS = 2500')));
    }
    if (!k.startsWith('/Jocs/') || !fs.existsSync(path.join(ARREL, k.slice(6)))) { r.writeHead(404); return r.end(); }
    if (x.espatllat) { r.writeHead(503, { 'content-type': 'text/html' }); return r.end('<h1>503</h1>'); }
    x.demanats.push(cami + (cua ? '?' + cua : ''));
    if (x.tallaAls && x.demanats.length > x.tallaAls) return r.destroy();
    let cos = !cua && x.endarrerits.get(k) || cosDe(k); const e = k.split('.').pop();
    const cap = { 'content-type': TIPUS[e] || 'application/octet-stream', 'cache-control': 'max-age=0' };
    if (!/png|jpg/.test(e)) { cos = zlib.gzipSync(cos, { level: 1 }); cap['content-encoding'] = 'gzip'; }
    x.bytes += cos.length; r.writeHead(200, { ...cap, 'content-length': cos.length });
    if (x.mig) return r.write(cos.subarray(0, cos.length >> 1));
    r.end(cos);
  });
  const arrel = 'http://localhost:' + await escolta(web) + '/Jocs/', errors = [];
  const cx = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true });
  await cx.addInitScript(() => { localStorage.setItem('jugador', 'TST'); localStorage.setItem('jocs-primer', '0'); });
  return Object.assign(x, { cx, arrel, errors,
    // torna la cobertura: les connexions que s'havien quedat penjades es tanquen
    torna() { x.penja = false; for (const s of penjades) s.destroy(); penjades.clear(); },
    async obre(f, max = 9000) {
      const p = await cx.newPage(), t = Date.now(); p.on('pageerror', e => errors.push(f + ': ' + e));
      const be = await p.goto(arrel + f, { timeout: max, waitUntil: 'domcontentloaded' }).then(() => true, () => false);
      p.be = be; p.s = (Date.now() - t) / 1000; return p;
    },
    // espera que la versió sigui sencera al mòbil i les velles esborrades
    async instal(p, v) {
      for (let i = 0; i < 160; i++) {
        const c = await p.evaluate(async () => Object.fromEntries(await Promise.all((await caches.keys()).map(async k => [k, (await (await caches.open(k)).keys()).length]))));
        if (Object.keys(c).join() === 'jocs-v' + v && c['jocs-v' + v] >= Object.keys(ARA).length) return c['jocs-v' + v];
        await espera(100);
      }
      return 0;
    },
    async comenca() {
      const p = await x.obre(''); const n = await x.instal(p, x.versio);
      for (let i = 0; i < 40 && !await p.evaluate(() => !!navigator.serviceWorker.controller); i++) await espera(50);
      return { p, n };
    },
    async novaVersio(p) { x.versio++; x.demanats.length = 0; x.bytes = 0; await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()).catch(() => { })); },
    // l'empremta del que hi ha desat de debò al mòbil
    desat: (p, f) => p.evaluate(async f => { const r = await (await caches.open((await caches.keys()).sort().pop())).match('/Jocs/' + f); if (!r) return ''; const h = await crypto.subtle.digest('SHA-256', await r.arrayBuffer()); return [...new Uint8Array(h)].slice(0, 6).map(x => x.toString(16).padStart(2, '0')).join(''); }, f),
    ara: f => empremta(cosDe('/Jocs/' + f)),
    async tanca() { await cx.close(); for (const s of [api, web]) { s.closeAllConnections?.(); s.close(); } },
  });
}

const ESCENES = {
  async 'amb connexió'(m) {
    const { p, n } = await m.comenca();
    diu(n >= Object.keys(ARA).length, `la primera vegada es desen tots els fitxers (${n})`);
    diu(await m.desat(p, 'thumbs/moon_patrol.png') === m.ara('thumbs/moon_patrol.png'), 'també la miniatura del Totterreny, que faltava a la llista d\'abans');
    m.canvia('gofra.html', '<script>window.MARCA="arreglat"</script>');
    let q = await m.obre('gofra.html');
    diu(await q.evaluate(() => window.MARCA) === 'arreglat', 'amb connexió, un joc arreglat es veu de seguida, encara que la versió no hagi canviat');
    m.demanats.length = 0; const l = await q.evaluate(async () => (await (await fetch('dades/formes.txt')).text()).length);
    diu(l > 1e6 && !m.demanats.some(u => /formes/.test(u)), 'els diccionaris surten de la còpia del mòbil, sense baixar-los');
    await q.evaluate(() => Records.envia('tetris', 999));
    diu(m.posts.includes('/records/tetris'), 'enviar una puntuació arriba al servidor');
    diu(await q.evaluate(async () => !(await (await caches.open((await caches.keys())[0])).keys()).some(k => k.method !== 'GET')), 'i no passa per la memòria de l\'app');
    q = await m.obre('fotos/' + fs.readdirSync(path.join(ARREL, 'fotos')).filter(f => /\.jpg$/.test(f))[0]); m.mort = true;
    q = await m.obre('fotos/' + fs.readdirSync(path.join(ARREL, 'fotos')).filter(f => /\.jpg$/.test(f))[0]);
    diu(q.be, 'una foto del Trencaclosques ja vista es torna a obrir sense connexió');
  },
  async 'el servidor no respon'(m) {
    await m.comenca(); m.penja = true;
    let q = await m.obre('sopa.html');
    const joc = await q.evaluate(() => typeof Records === 'object' && typeof obreDia === 'function').catch(() => false);
    diu(q.be && q.s > 2.5 && q.s < 4.5 && joc, `si el servidor no respon, el joc s'obre igual en ${q.s.toFixed(1)} segons (abans, mai)`);
    q = await m.obre('penjat.html');
    diu(q.be && q.s < 1.2 && await q.evaluate(() => typeof Records === 'object'), `i el següent, a l'instant (${q.s.toFixed(1)} s)`);
    q = await m.obre(''); diu(q.be && q.s < 1.2 && await q.evaluate(() => document.querySelectorAll('a.btn').length > 50), `i tornar a la portada, també (${q.s.toFixed(1)} s)`);
    await espera(2600); m.torna(); m.canvia('sopa.html', '<script>window.MARCA="nova"</script>');
    q = await m.obre('sopa.html'); diu(await q.evaluate(() => window.MARCA) === 'nova', 'quan torna la cobertura, les pàgines tornen a venir del servidor');
  },
  async 'el joc s\'atura a mig arribar'(m) {
    await m.comenca(); m.mig = true;
    const q = await m.obre('lletres.html');
    diu(q.be && q.s < 4.5 && await q.evaluate(() => typeof obreDia === 'function').catch(() => false), `si la pàgina s'atura a mig arribar, surt la còpia sencera (${q.s.toFixed(1)} s)`);
  },
  async 'sense connexió'(m) {
    await m.comenca(); m.mort = true;
    let q = await m.obre('impremta.html?x=1#repte=PROVA&n=ANA&p=12&c=1');
    diu(q.be && q.s < 1.5 && await q.evaluate(() => /repte=PROVA/.test(location.hash) && location.search === '?x=1'), `sense connexió, s'obre a l'instant (${q.s.toFixed(1)} s) i l'enllaç d'un repte segueix sencer`);
    q = await m.obre('garbuix.html'); await q.waitForTimeout(700);
    diu(await q.evaluate(async () => (await (await fetch('dades/paraules.txt')).text()).length > 5e5), 'i el Garbuix té el diccionari');
    q = await m.obre('tetris.html');
    const r = await q.evaluate(() => Records.llista('tetris')), e = await q.evaluate(async () => { const x = await Records.envia('tetris', 5); return [x, Records.pendents().length]; });
    diu(e[0] === null && e[1] === 1, 'una puntuació sense connexió no es dona per enviada: queda pendent');
    diu(r === null || r[0].n === 'ANA', 'i els rècords són els últims que es van veure, o cap');
  },
  async 'una versió nova'(m) {
    const { p } = await m.comenca();
    m.canvia('gofra.html', '<!-- 2 -->'); m.canvia('dades/formes.txt', 'zzzprova\n'); await m.novaVersio(p);
    const n = await m.instal(p, 501), d = m.demanats.filter(u => !/^\/Jocs\/$/.test(u));
    diu(n >= Object.keys(ARA).length && d.sort().join() === '/Jocs/dades/formes.txt,/Jocs/gofra.html', `una versió nova només baixa els fitxers que han canviat (${d.map(u => u.slice(6)).join(' i ')}; ${(m.bytes / 1e6).toFixed(2)} MB en lloc de tots ${n})`);
    diu(await m.desat(p, 'gofra.html') === m.ara('gofra.html') && await m.desat(p, 'dades/formes.txt') === m.ara('dades/formes.txt') && await m.desat(p, 'poble.html') === m.ara('poble.html'), 'i a la memòria hi ha els nous i els que no han canviat');
    const q = await m.obre('estel.html');
    diu(await q.evaluate(async () => (await (await fetch('dades/formes.txt')).text()).endsWith('zzzprova\n')), 'el diccionari canviat és el que fan servir els jocs');
    // el servidor encara té el fitxer vell a l'adreça de sempre
    m.endarrerits.set('/Jocs/dades/paraules.txt', fs.readFileSync(path.join(ARREL, 'dades/paraules.txt')));
    m.canvia('dades/paraules.txt', 'zzzdues\n'); await m.novaVersio(p); await m.instal(p, 502);
    diu(await m.desat(p, 'dades/paraules.txt') === m.ara('dades/paraules.txt') && m.demanats.some(u => /paraules\.txt\?v=/.test(u)), 'si el servidor encara té el fitxer vell, el torna a demanar fins que té el bo');
    diu(!m.errors.length, 'sense errors de JavaScript' + (m.errors[0] ? ': ' + m.errors[0] : ''));
  },
  async 'el servidor té un mal dia'(m) {
    await m.comenca(); m.espatllat = true;
    const q = await m.obre('sopa.html');
    diu(q.be && await q.evaluate(() => typeof obreDia === 'function').catch(() => false), 'si el servidor respon amb un error, surt la còpia del mòbil');
  },
  async 'es talla a mitges'(m) {
    const { p } = await m.comenca();
    for (const f of fitxers().filter(f => /^thumbs/.test(f)).slice(0, 12)) m.canvia(f, 'x');
    m.tallaAls = 6; await m.novaVersio(p); await espera(1200);
    const vella = await p.evaluate(() => caches.keys());
    diu(vella.includes('jocs-v500'), 'si la baixada d\'una versió nova es talla, la d\'abans segueix sencera');
    const q = await m.obre('sopa.html'); diu(q.be, 'i els jocs s\'obren');
    m.tallaAls = 0; m.demanats.length = 0; await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()).catch(() => { }));
    const n = await m.instal(p, 501), d = m.demanats.filter(u => /thumbs/.test(u)).length;
    diu(n > 0 && d <= 12, `i quan es torna a provar, s'acaba (${d} fitxers més)`);
  },
  async 'des de la versió d\'abans'(m) {
    const { p } = await m.comenca();
    m.vell = false; m.canvia('sopa.html', '<!-- 3 -->'); await m.novaVersio(p);
    const n = await m.instal(p, 501), d = m.demanats.filter(u => u !== '/Jocs/');
    diu(n >= Object.keys(ARA).length && d.join() === '/Jocs/sopa.html', `venint del sw.js d'abans, també només baixa el que ha canviat (${d.map(u => u.slice(6)).join(', ')})`);
    m.penja = true; const q = await m.obre('gofra.html');
    diu(q.be && q.s < 4.5, `i ja s'obre amb la cobertura dolenta (${q.s.toFixed(1)} s)`);
  },
};
const cua = Object.entries(ESCENES).filter(([n]) => !process.argv[2] || n.includes(process.argv[2]));
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let f; (f = cua.shift());) {
    const m = await mon({ vell: /versió d'abans/.test(f[0]) });
    try { await f[1](m); } catch (e) { diu(false, `${f[0]}: ${String(e).split('\n')[0]}`); }
    await m.tanca();
  }
}));
console.log(linies.join('\n'));
console.log(malament ? `\n${malament} coses malament` : '\nTot bé');
await b.close();
process.exit(malament ? 1 : 0);
