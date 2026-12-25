// Comprova que cap partida del dia no es perdi. Abans, si acabaves i tancaves
// l'app sense prémer D'ACORD al quadre de les inicials (o abans que sortís), no
// s'enviava mai: la portada deia ✓ FET i a la lliga era com no haver-hi jugat.
//
// Aquí el navegador parla amb el codi de debò del Worker (worker/records.js),
// amb un KV de mentida que triga una mica a respondre, i cada escena fa el que
// faria una persona: acabar i tancar, tancar amb poca cobertura, tornar-hi,
// canviar les inicials, jugar des d'un altre mòbil... I els divuit jocs amb
// partida del dia, un per un, apunten el resultat a l'instant d'acabar-la.
// També les que es queden a mitges: l'endemà hi compten els punts que es
// portaven, i la d'aquell dia comença de zero.
//
//   node scripts/prova-pendents.mjs

import http from 'http';
import fs from 'fs';
import path from 'path';
import { AsyncLocalStorage } from 'async_hooks';
import { fileURLToPath } from 'url';
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import worker from '../worker/records.js';

const ARREL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TIPUS = { html: 'text/html; charset=utf-8', js: 'text/javascript', json: 'application/json', png: 'image/png', jpg: 'image/jpeg', txt: 'text/plain; charset=utf-8' };
const espera = ms => new Promise(ok => setTimeout(ok, ms));
const AVUI = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());

let malament = 0;
const linies = [];
const diu = (be, text) => { if (!be) malament++; linies.push(`${be ? '✓' : '✗'} ${text}`); };
const escolta = s => new Promise(ok => s.listen(0, () => ok(s.address().port)));

// Cada mon té el seu rellotge (m.avanca), que el Worker es pensi que ja és
// demà sense tocar el de les altres escenes, que corren alhora
const mons = new AsyncLocalStorage(), ARA = Date.now;
Date.now = () => ARA() + (mons.getStore()?.desf || 0);
const dia = (dies = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date(ARA() + dies * 864e5));

const b = await chromium.launch();

// Un mon a part per a cada escena: el servidor de records (amb el seu KV), la
// web i els mobils que calguin.
async function mon() {
  const kv = new Map(), md = new Map(), reg = [], xarxa = { lent: 0, mort: false }, rellotge = { desf: 0 };
  const env = { ESPERA_RECLAMA: 5, MEMORIA: 0, RECORDS: {
    get: async k => { await espera(8); return kv.has(k) ? kv.get(k) : null; },
    getWithMetadata: async k => { await espera(8); return { value: kv.has(k) ? kv.get(k) : null, metadata: md.get(k) || null }; },
    put: async (k, v, o) => { await espera(8); kv.set(k, v); if (o && o.metadata) md.set(k, o.metadata); else md.delete(k); },
    delete: async k => { kv.delete(k); md.delete(k); },
    list: async ({ prefix = '' } = {}) => ({ keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name, metadata: md.get(name) })), list_complete: true }),
  } };
  const servidor = http.createServer((q, r) => {
    let cos = '';
    q.on('data', d => cos += d).on('end', async () => {
      if (xarxa.mort) return r.destroy();
      const post = q.method === 'POST' && q.url.startsWith('/records/');
      if (q.method === 'OPTIONS' || post) { const c = post ? JSON.parse(cos) : {}; reg.push({ ...c, mig: c.m, m: q.method, joc: q.url.slice(9) }); }
      if (q.url.startsWith('/lliga')) reg.push({ m: 'GET', joc: 'lliga' });
      if (q.url.startsWith('/mitges/')) reg.push({ m: 'MIG', joc: q.url.slice(8), ...JSON.parse(cos) });
      if (xarxa.lent && !post) await espera(xarxa.lent);
      const res = await mons.run(rellotge, () => worker.fetch(new Request('http://localhost' + q.url, { method: q.method, headers: { 'content-type': q.headers['content-type'] || '' }, body: post || q.method === 'POST' ? cos : undefined }), env, { waitUntil() { } }));
      const text = await res.text();
      r.writeHead(res.status, Object.fromEntries(res.headers)); r.end(text);
    });
  });
  const port = await escolta(servidor);
  const web = http.createServer((q, r) => {
    let u = decodeURIComponent(q.url.split('?')[0]).replace(/^\/Jocs/, ''); if (u === '/') u = '/index.html';
    const f = path.join(ARREL, u);
    if (!f.startsWith(ARREL) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    let d = fs.readFileSync(f);
    if (u === '/records.js') d = String(d).replace('https://jocs-records.oscarbellosido.workers.dev', 'http://localhost:' + port);
    r.writeHead(200, { 'content-type': TIPUS[u.split('.').pop()] || 'application/octet-stream' }); r.end(d);
  });
  const portWeb = await escolta(web), ctxs = [], errors = [];
  const m = { kv, reg, xarxa, errors,
    posts: joc => reg.filter(x => x.m === 'POST' && (!joc || x.joc.startsWith(joc + '_dia/'))),
    mitges: joc => reg.filter(x => x.m === 'MIG' && x.joc.startsWith(joc + '_dia/')),
    taula: (joc, d = AVUI) => JSON.parse(kv.get('joc:' + joc + '_dia:' + d) || '[]'),
    // d'aquí endavant, per al servidor i per als mòbils (en obrir una pàgina), ja és un altre dia
    avanca(dies) { rellotge.desf = dies * 864e5; },
    jugat: joc => (JSON.parse(kv.get('jugat:' + joc + '_dia:' + AVUI) || '{"n":[]}').n),
    // un mobil (o un ordinador): amb les seves inicials, o sense
    async mobil(inicials) {
      const cx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, serviceWorkers: 'block' });
      ctxs.push(cx);
      await cx.addInitScript(n => { if (!localStorage.getItem('jocs-primer')) { localStorage.setItem('jocs-primer', '0'); if (n) localStorage.setItem('jugador', n); } }, inicials || '');
      return { cx, async obre(f) {
        const p = await cx.newPage(); p.on('pageerror', e => errors.push(f + ': ' + e));
        if (rellotge.desf) await p.addInitScript(d => {
          const D = Date;
          window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + d); } static now() { return D.now() + d; } };
        }, rellotge.desf);
        await p.goto('http://localhost:' + portWeb + '/Jocs/' + f); await p.waitForTimeout(350); return p;
      } };
    },
    async tanca() { for (const c of ctxs) await c.close(); servidor.closeAllConnections?.(); servidor.close(); web.closeAllConnections?.(); web.close(); },
  };
  return m;
}
const pendents = p => p.evaluate(() => Records.pendents());
const fins = async (f, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await espera(60); } return false; };
// el que fa el mobil quan es mata l'app de cop: no avisa ningu
const mata = async p => { await p.evaluate(() => { navigator.sendBeacon = () => false; }); await p.close(); };
// acaba el Xifres d'avui (480 punts) i en surt el quadre del final
const acabaXifres = (p, mira = true, punts = [150, 0, 120, 110]) => p.evaluate(([mira, punts]) => {
  document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); });
  mode = 'dia'; dia = diaAvui(); numero = numeroDe(dia);
  D = { v: 1, dia, n: numero, r: 5, ini: Date.now(), punts, dist: punts.map(x => x ? 0 : 30), mv: null, md: null };
  puntsRonda = punts.some(x => x) ? 100 : 0; millorDist = puntsRonda ? 0 : 30; acabaRondaDia(); if (mira) seguentDia();
}, [mira, punts]);
// deixa el Xifres d'avui a mitges: dues rondes fetes (150 i 120) i, a la
// tercera, a 4 de l'objectiu (60): 330 punts
const migXifres = p => p.evaluate(() => { obreDia(); D.r = 3; D.ini = Date.now(); D.punts = [150, 120]; D.dist = [0, 0]; D.mv = 104; D.md = 4; desaD(); });
const mitges = p => p.evaluate(() => Records.mitges());
const surt = async p => { await p.goto(p.url().replace(/[a-z_]+\.html$/, 'index.html')); return p; };
const quadre = p => p.waitForSelector('#rec-ok', { timeout: 5000 }).then(() => true, () => false);
const taulaFinal = p => p.waitForFunction(() => { const e = document.getElementById('taula'); return e && !e.textContent.startsWith('…') && e.textContent.length > 3; }, null, { timeout: 9000 }).then(() => p.innerText('#taula'), () => '');

const ESCENES = {
  async 'acabar i prémer D\'ACORD'(m) {
    const a = await m.mobil('ANA'), p = await a.obre('xifres.html');
    await acabaXifres(p); const q = await quadre(p);
    diu(q && (await pendents(p)).length === 1, 'amb el quadre de les inicials obert, el resultat ja és a la llista de pendents');
    diu(m.posts().length === 0, 'i encara no s\'ha enviat (pots canviar les inicials)');
    await p.tap('#rec-ok'); const t = await taulaFinal(p);
    diu(m.taula('xifres').map(e => e.n + e.p).join() === 'ANA480' && /ANA/.test(t) && /ARA MATEIX GUANYES/.test(t), 'prement D\'ACORD, va a la taula i ho diu');
    diu(!(await pendents(p)).length, 'i ja no queda res per enviar');
    diu(!m.reg.some(x => x.m === 'OPTIONS' && /xifres/.test(x.joc)), 'el navegador no ha de demanar permís abans d\'enviar-ho (una petició menys)');
    await p.close(); const p2 = await a.obre('index.html'); await p2.waitForTimeout(1900);
    diu(m.posts('xifres').length === 1, 'obrint la portada després, no es torna a enviar res');
  },
  async 'tancar l\'app sense D\'ACORD'(m) {
    const a = await m.mobil('BET'); let p = await a.obre('xifres.html');
    await acabaXifres(p); await quadre(p); await mata(p);
    diu(m.posts().length === 0, 'si es mata l\'app amb el quadre obert, el servidor no en sap res');
    p = await a.obre('index.html');
    diu(await fins(() => m.taula('xifres').length === 1), 'però en tornar a obrir la portada, s\'envia sol');
    diu(await fins(async () => !(await pendents(p)).length), 'i surt de la llista de pendents');
    diu(await fins(() => { const i = m.reg.findIndex(x => x.m === 'POST' && /xifres/.test(x.joc)); return m.reg.slice(i + 1).some(x => x.joc === 'lliga'); }),
      'i la portada torna a demanar la classificació, que ja ha canviat');
    await p.close(); p = await a.obre('xifres.html'); await p.evaluate(() => obreDia());
    const t = await taulaFinal(p);
    diu(!(await p.$('#rec-ok')) && /BET/.test(t) && !/ja hi havies jugat/.test(t), 'tornant al joc, no demana les inicials ni diu que ja hi havies jugat');
    diu(await p.evaluate(() => [...document.querySelectorAll('#taula tr')].some(r => /BET/.test(r.textContent) && r.style.color === 'rgb(255, 255, 0)')), 'i la teva fila hi surt marcada');
    diu(m.taula('xifres').length === 1 && m.jugat('xifres').length === 1, 'a la taula hi surts un sol cop');
  },
  async 'marxar de l\'app amb el quadre obert'(m) {
    const a = await m.mobil('CAR'), p = await a.obre('xifres.html');
    await acabaXifres(p); await quadre(p);
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    diu(await fins(() => m.taula('xifres').length === 1, 2500), 'passant a una altra app amb el quadre obert, s\'envia a l\'instant amb les inicials de sempre');
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await p.tap('#rec-ok'); const t = await taulaFinal(p);
    diu(/CAR/.test(t) && /ARA MATEIX GUANYES/.test(t) && !/ja hi havies jugat/.test(t), 'tornant-hi i prement D\'ACORD, el quadre és el de sempre');
    diu(m.taula('xifres').length === 1 && m.jugat('xifres').join() === 'CAR', 'i no hi surts dos cops');
  },
  async 'tornar enrere amb el quadre obert'(m) {
    const a = await m.mobil('DAN'), p = await a.obre('xifres.html');
    await acabaXifres(p); await quadre(p);
    await p.goto(p.url().replace('xifres.html', 'index.html'));
    diu(await fins(() => m.taula('xifres').length === 1, 1200), 'tornant a la portada sense prémer D\'ACORD, també s\'envia a l\'instant');
    await p.waitForTimeout(2300);
    diu(m.taula('xifres').length === 1 && !(await pendents(p)).length, 'i un sol cop, encara que la portada ho torni a provar');
  },
  async 'mig canviant les inicials'(m) {
    const a = await m.mobil('EVA'), p = await a.obre('xifres.html');
    await acabaXifres(p); await quadre(p); await p.fill('#rec-nom', 'PO');
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await espera(700);
    diu(m.posts().length === 0, 'si estaves canviant les inicials, no s\'envia amb les d\'abans');
    await p.fill('#rec-nom', 'POL'); await p.tap('#rec-ok'); await taulaFinal(p);
    diu(m.taula('xifres').map(e => e.n).join() === 'POL', 'i prement D\'ACORD, va amb les noves i prou');
    diu(!(await pendents(p)).length, 'sense deixar res pendent amb les velles');
  },
  async 'sense veure el resum del final'(m) {
    const a = await m.mobil('FEL'); let p = await a.obre('xifres.html');
    await acabaXifres(p, false); await mata(p);
    p = await a.obre('penjat.html');
    diu(await fins(() => m.taula('xifres').map(e => e.n + e.p).join() === 'FEL480'), 'tancant al resultat de l\'última ronda, s\'envia en obrir qualsevol altre joc');
  },
  async 'poca cobertura'(m) {
    const a = await m.mobil('GIL'); let p = await a.obre('xifres.html');
    m.xarxa.lent = 4000; await acabaXifres(p); await espera(900);
    diu(!(await p.$('#rec-ok')), 'amb poca cobertura, el quadre de les inicials triga a sortir');
    await mata(p); m.xarxa.lent = 0; p = await a.obre('index.html');
    diu(await fins(() => m.taula('xifres').length === 1), 'i si tanques abans, tampoc no es perd');
  },
  async 'sense connexió'(m) {
    const a = await m.mobil('HUG'), p = await a.obre('xifres.html');
    m.xarxa.mort = true; await acabaXifres(p); const t = await taulaFinal(p);
    diu(/s'enviarà sola/.test(t) && (await pendents(p)).length === 1, 'sense connexió, diu que s\'enviarà sola i queda pendent');
    m.xarxa.mort = false; await p.evaluate(() => dispatchEvent(new Event('online')));
    diu(await fins(() => m.taula('xifres').length === 1), 'i s\'envia quan torna la cobertura');
    m.xarxa.mort = true;
    const p2 = await a.obre('penjat.html'); await p2.evaluate(() => { obreDia(); P.guanyat = true; P.errors = 1; acaba(); }); await taulaFinal(p2);
    m.xarxa.mort = false; await p2.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
    diu(await fins(() => m.taula('penjat').map(e => e.p).join() === '700'), 'o quan tornes a l\'app sense tornar-la a carregar');
  },
  async 'sense inicials'(m) {
    const a = await m.mobil(''); let p = await a.obre('xifres.html');
    await acabaXifres(p); diu(await quadre(p) && /LA PARTIDA D'AVUI/.test(await p.innerText('body')), 'sense inicials, les demana sempre');
    await mata(p); p = await a.obre('index.html'); await espera(1900);
    diu(m.posts().length === 0 && (await pendents(p)).length === 1, 'si tanques sense posar-les, no es pot enviar encara, però es guarda');
    await p.evaluate(() => localStorage.setItem('jugador', 'IRE')); await p.close();
    p = await a.obre('sopa.html');
    diu(await fins(() => m.taula('xifres').map(e => e.n).join() === 'IRE'), 'i s\'envia quan en poses (en un altre joc o al xat)');
    diu(await fins(async () => !(await pendents(p)).length), 'i surt de la llista');
  },
  async 'amb zero punts'(m) {
    const a = await m.mobil('JAN'); let p = await a.obre('xifres.html');
    await acabaXifres(p, false, [0, 0, 0, 0]); await mata(p); p = await a.obre('index.html');
    diu(await fins(() => m.jugat('xifres').join() === 'JAN'), 'fer 0 i tancar també compta com haver-hi jugat');
    diu(m.taula('xifres').length === 0, 'encara que no surti a la taula');
  },
  async 'des d\'un altre mòbil'(m) {
    const a = await m.mobil('KIM'), c = await m.mobil('KIM');
    let p = await a.obre('xifres.html'); await acabaXifres(p); await quadre(p); await p.tap('#rec-ok'); await taulaFinal(p);
    p = await c.obre('xifres.html'); await acabaXifres(p, true, [150, 150, 150, 150]); await quadre(p); await p.tap('#rec-ok');
    const t = await taulaFinal(p);
    diu(/Avui ja hi havies jugat/.test(t) && m.taula('xifres').map(e => e.p).join() === '480', 'repetint-la en un altre mòbil, ho segueix dient i només compta la primera');
    diu(!(await pendents(p)).length, 'i no es queda provant-ho per sempre');
  },
  async 'L\'Estel, que va pujant'(m) {
    const a = await m.mobil('LIA'); let p = await a.obre('estel.html');
    const envia = pts => p.evaluate(async pts => { await Records.envia('estel_dia/' + diaAvui(), pts); }, pts);
    await envia(40); await envia(90);
    diu(m.taula('estel').map(e => e.p).join() === '90', 'els punts de L\'Estel segueixen pujant durant el dia');
    m.xarxa.mort = true; await envia(120); m.xarxa.mort = false; await p.close(); p = await a.obre('index.html');
    diu(await fins(() => m.taula('estel').map(e => e.p).join() === '120'), 'i els que no s\'han pogut enviar, arriben després');
  },
  // ---- les que es queden a mitges ----
  async 'a mitges, i l\'endemà'(m) {
    const a = await m.mobil('ANA'), c = await m.mobil('BOB'); let p = await a.obre('xifres.html');
    await migXifres(p);
    diu((await mitges(p))['xifres_dia/' + AVUI]?.p === 330, 'a mitges: el mòbil recorda els punts que portes (330)');
    await surt(p);
    diu(await fins(() => m.mitges('xifres').map(x => x.nom + x.punts).join() === 'ANA330'), 'i en sortir del joc els envia a part');
    await espera(1900);
    diu(!m.taula('xifres').length && !m.jugat('xifres').length && !m.posts().length, 'però avui encara no és a la taula, que la pots acabar');
    m.avanca(1); const q = await c.obre('index.html');
    diu(await fins(() => m.taula('xifres').map(e => e.n + e.p).join() === 'ANA330'), 'l\'endemà, quan algú obre la portada (sigui qui sigui), ja hi compten');
    await q.close(); await p.close(); p = await a.obre('index.html');
    diu(await fins(() => m.posts('xifres').length === 1) && m.posts('xifres')[0].mig === 1 && m.posts('xifres')[0].s === null, 'el teu mòbil també ho envia, i diu que era a mitges');
    diu(await fins(async () => !(await pendents(p)).length && !Object.keys(await mitges(p)).length) && m.taula('xifres').map(e => e.n + e.p).join() === 'ANA330' && m.jugat('xifres').join() === 'ANA', 'sense sortir-hi dos cops ni deixar res pendent');
    await p.close(); p = await a.obre('xifres.html');
    diu(await p.evaluate(() => { obreDia(); return D.r === 1 && !D.punts.length && !D.ini && totalDia() === 0; }) && !Object.keys(await mitges(p)).length && !m.taula('xifres', dia(1)).length, 'i el d\'avui comença de zero');
  },
  async 'a mitges, amb una altra app oberta'(m) {
    const a = await m.mobil('CLO'), p = await a.obre('xifres.html');
    const amaga = v => p.evaluate(v => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, v);
    await migXifres(p); await amaga(true);
    diu(await fins(() => m.mitges('xifres').length === 1, 2500), 'passant a una altra app, també s\'envien');
    await amaga(false); await amaga(true); await espera(400);
    diu(m.mitges('xifres').length === 1, 'i no es tornen a enviar si no n\'has fet cap més');
    await amaga(false); await p.evaluate(() => { D.punts = [150, 120, 100]; D.ini = 0; D.md = null; desaD(); }); await amaga(true);
    diu(await fins(() => m.mitges('xifres').map(x => x.punts).join() === '330,370'), 'si n\'has fet més, sí');
  },
  async 'a mitges sense cobertura'(m) {
    const a = await m.mobil('DIN'); let p = await a.obre('xifres.html');
    await migXifres(p); m.xarxa.mort = true; await surt(p); await espera(600); await p.close();
    m.xarxa.mort = false; m.avanca(1); p = await a.obre('gofra.html');
    diu(!m.mitges('xifres').length && await fins(() => m.taula('xifres').map(e => e.n + e.p).join() === 'DIN330'), 'si en sortir no hi havia cobertura, s\'envien l\'endemà en obrir qualsevol joc');
  },
  async 'a mitges i després acabada'(m) {
    const a = await m.mobil('EMA'); let p = await a.obre('xifres.html');
    await migXifres(p); await surt(p); await fins(() => m.mitges('xifres').length === 1); await p.close();
    p = await a.obre('xifres.html'); await acabaXifres(p); await quadre(p); await p.tap('#rec-ok'); await taulaFinal(p);
    diu(m.taula('xifres').map(e => e.n + e.p).join() === 'EMA480' && !Object.keys(await mitges(p)).length, 'si hi tornes i l\'acabes, compta l\'acabada');
    await p.close(); m.avanca(1); p = await a.obre('index.html'); await espera(2200);
    diu(m.taula('xifres').map(e => e.n + e.p).join() === 'EMA480' && m.jugat('xifres').length === 1 && m.posts('xifres').length === 1, 'i l\'endemà no canvia res');
  },
  async 'a mitges sense inicials'(m) {
    const a = await m.mobil(''); let p = await a.obre('xifres.html');
    await migXifres(p); await surt(p); await espera(400); await p.close();
    m.avanca(1); p = await a.obre('index.html');
    diu(await fins(async () => (await pendents(p)).length === 1) && !m.mitges('xifres').length && !m.posts().length, 'sense inicials no s\'envia res, però es guarda');
    await p.evaluate(() => localStorage.setItem('jugador', 'FIN')); await p.close(); p = await a.obre('sopa.html');
    diu(await fins(() => m.taula('xifres').map(e => e.n + e.p).join() === 'FIN330'), 'i hi compten quan en poses');
  },
  async 'acabada passada la mitjanit'(m) {
    const a = await m.mobil('GAL'), c = await m.mobil('BOB'), p = await a.obre('xifres.html');
    await migXifres(p);
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await fins(() => m.mitges('xifres').length === 1);
    m.avanca(1); const q = await c.obre('index.html'); await fins(() => m.taula('xifres').length === 1);
    // el joc s'havia quedat obert: ja és demà, i l'acaba
    await p.evaluate(() => { const D0 = Date; window.Date = class extends D0 { constructor(...x) { if (x.length) super(...x); else super(D0.now() + 864e5); } static now() { return D0.now() + 864e5; } };
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await espera(1500); const abans = m.posts('xifres').length;
    await p.evaluate(() => { D.r = 5; D.punts = [150, 0, 120, 110]; D.dist = [0, 30, 0, 0]; puntsRonda = 100; millorDist = 0; acabaRondaDia(); seguentDia(); });
    await quadre(p); await p.tap('#rec-ok'); const t = await taulaFinal(p);
    diu(!abans && m.taula('xifres').map(e => e.n + e.p).join() === 'GAL480' && !/ja hi havies jugat/.test(t), 'si el joc s\'havia quedat obert i l\'acabes passada la mitjanit, mana l\'acabada');
  },
  async 'el que no és del dia'(m) {
    const a = await m.mobil('HAN'), p = await a.obre('impremta.html');
    const lliure = await p.evaluate(() => { hideMsg(); novaPartida('lliure', 'PROVA'); P.total = 900; desaPartida(); return Records.mitges(); });
    // la del dia, repetida: ja no compta
    const repetida = await p.evaluate(() => { localStorage.setItem('impremta-dia', diaAvui()); novaPartida('dia', 'DIA-' + diaAvui()); P.total = 700; desaPartida(); return Records.mitges(); });
    diu(!Object.keys(lliure).length && !Object.keys(repetida).length, 'ni les partides lliures ni la del dia repetida no s\'hi apunten');
  },
  async 'els rècords de sempre'(m) {
    const a = await m.mobil('MAX'), p = await a.obre('tetris.html');
    const r = p.evaluate(async () => { const x = await Records.fiPartida('tetris', 5000); return x.html; });
    await quadre(p); diu(!(await pendents(p)).length, 'a les màquines, els rècords van com sempre: no queden pendents');
    await p.tap('#rec-ok'); diu(/MAX/.test(await r), 'i s\'apunten en prémer D\'ACORD');
  },
};

// Cada joc del dia, un per un: acabar la partida ha d'apuntar el resultat a
// l'instant, i els punts han de ser els mateixos que envia el quadre del final.
const FINALS = {
  xifres: `mode='dia';dia=diaAvui();numero=numeroDe(dia);D={v:1,dia,n:numero,r:5,ini:Date.now(),punts:[150,0,120,110],dist:[0,30,0,0],mv:null,md:null};puntsRonda=100;millorDist=0;acabaRondaDia();setTimeout(seguentDia,400)`,
  sopa: `obreDia();P.trobades=S.paraules.map((_,i)=>i);P.temps=150;acaba()`,
  penjat: `obreDia();P.guanyat=true;P.errors=2;acaba()`,
  quadres: `obreDia();P.temps=321;acaba()`,
  trencaclosques: `await obreDia();G.temps=222;G.peces.forEach(q=>q.e='l');acaba()`,
  paraula: `obreDia();P.intents=[P.sol];P.fi=true;P.guanyat=true;acaba()`,
  caixa: `obreDia();P.intents=[{c:P.codi.slice(),lloc:4,mal:0}];P.fi=true;P.guanyat=true;acaba()`,
  fils: `obreDia();P.fi=true;P.fets=P.ws.map(()=>'b');P.trobades=P.ws.map((_,i)=>i);P.usades=2;acaba()`,
  encreuats: `obreDia();for(const [k,o] of G.cel)P.ll[k]=o.l;P.temps=200;comprova()`,
  lletres: `obreDia();P.rondes.forEach((r,i)=>{r.ini=Date.now();r.millor=i<3?'casa':'';r.fi=i<4});P.r=4;tancaRonda(false)`,
  gofra: `obreDia();for(let f=0;f<5;f++)for(let k=0;k<5;k++)if(!FORAT(f,k))G.cur[f][k]=G.sol[f][k];G.queden=9;G.fi='guanyat';acaba()`,
  impremta: `novaPartida('dia','DIA-'+diaAvui());P.total=1234;perd()`,
  abecedari: `obre('dia');R.comencada=true;state='joc';for(let i=0;i<18;i++)R.estat[i]=1;for(let i=18;i<25;i++)R.estat[i]=2;acaba()`,
  abecedari_dificil: `obre('dificil');R.comencada=true;state='joc';for(let i=0;i<9;i++)R.estat[i]=1;for(let i=9;i<25;i++)R.estat[i]=2;acaba()`,
  colles: `obreDia();R.fets=[0,1,2,3];acaba(true)`,
  poble: `obreDia();R.intents=[R.obj];R.encert=true;acaba()`,
  botifarra: `novaPartida('dia');G.ma=MANS_DIA-1;G.punts=[41,30];G.fase='joc';G.trumfo=0;G.contro=1;G.triador=0;G.torn=0;G.puntsMa=[50,17];G.mans=[[1],[2],[3],[4]];G.basa=[];hideMsg();for(let j=0;j<4;j++){cues=[];juga(G.torn,G.mans[G.torn][0])}setTimeout(seguentMa,1900)`,
  conquesta: `comenca('dia');S.ronda=8;acabaPartida(0)`,
};
const fitxer = j => j === 'abecedari_dificil' ? 'abecedari' : j;
async function joc(m, j) {
  const a = await m.mobil('NIL'), p = await a.obre(fitxer(j) + '.html');
  const r = await p.evaluate(async codi => {
    document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); });
    const crides = []; Records.fiPartida = async (t, q) => { crides.push([t, q]); return { html: 'ja', posicio: 0 }; };
    let mal = ''; try { await (0, eval)('(async()=>{' + codi + '})()'); } catch (e) { mal = String(e); }
    const ara = Records.pendents().map(x => [x.joc, x.punts]);
    for (let i = 0; i < 60 && !crides.length && !mal; i++) await new Promise(o => setTimeout(o, 100));
    return { ara, crides, mal };
  }, FINALS[j]);
  const be = !r.mal && r.ara.length === 1 && r.crides.length === 1 && r.ara[0].join() === r.crides[0].join() && r.ara[0][0] === j + '_dia/' + AVUI;
  await mata(p); const p2 = await a.obre('index.html');
  const arriba = await fins(() => m.jugat(j).join() === 'NIL', 4000);
  diu(be && arriba, `${j}: s'apunta a l'instant d'acabar (${r.ara[0] ? r.ara[0][1] + ' punts' : 'res'}) i arriba encara que es tanqui${be ? '' : ' ' + JSON.stringify(r)}`);
  await fins(async () => !(await pendents(p2)).length); await p2.close();
  // els que també es miren a mitges, ja s'hi mira allà
  if (j in DE_ZERO && !(j in MITGES)) { m.avanca(1); await comencaDeZero(m, a, j); }
}

// Els jocs on els punts es van sumant, deixats a mitges: el que diu el joc, els
// punts que ha de tenir, i el que arriba a la taula de l'endemà
const MITGES = {
  impremta: ["hideMsg();novaPartida('dia','DIA-'+diaAvui());P.total=1234;desaPartida()", 1234],
  lletres: ["obreDia();P.rondes.forEach((r,i)=>{if(i<2){r.ini=Date.now();r.millor=i?'casetes':'casa';r.fi=!i}});P.r=1;desaP()", 11],
  abecedari: ["obre('dia');R.comencada=true;state='joc';for(let i=0;i<7;i++)R.estat[i]=1;R.estat[7]=2;R.cur=8;desaDia()", 700],
  abecedari_dificil: ["obre('dificil');R.comencada=true;state='joc';for(let i=0;i<5;i++)R.estat[i]=1;R.cur=5;desaDia()", 500],
  colles: ["obreDia();hideMsg();[2,0].forEach(g=>{R.fets.push(g);desaDia()})", 200],
  poble: ["obreDia();hideMsg();window.lluny=NOMS.map((_,i)=>i).sort((x,y)=>km(x,R.obj)-km(y,R.obj))[40];intenta(lluny);window.esperats=400-Math.round(km(lluny,R.obj))", 'esperats'],
  botifarra: ["novaPartida('dia');G.ma=3;G.punts=[17,9];desaPartida()", 17],
  xifres: ["obreDia();D.r=2;D.punts=[130];D.dist=[0];D.ini=0;D.md=null;desaD()", 130],
};
async function aMitges(m, j) {
  const a = await m.mobil('NEU'); let p = await a.obre(fitxer(j) + '.html');
  const [codi, punts] = MITGES[j], clau = j + '_dia/' + AVUI;
  const r = await p.evaluate(async ([codi, punts]) => {
    document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); });
    let mal = ''; try { await (0, eval)('(async()=>{' + codi + '})()'); } catch (e) { mal = String(e); }
    return { mal, m: Records.mitges(), punts: typeof punts === 'string' ? window[punts] : punts, res: Records.pendents().length };
  }, [codi, punts]);
  const be = !r.mal && !r.res && Object.keys(r.m).join() === clau && r.m[clau].p === r.punts && r.punts > 0;
  await surt(p); const enviat = await fins(() => m.mitges(j).map(x => x.nom + x.punts).join() === 'NEU' + r.punts, 3000);
  await p.close(); m.avanca(1); p = await a.obre('index.html');
  const arriba = await fins(() => m.taula(j).map(e => e.n + e.p).join() === 'NEU' + r.punts, 4000);
  await fins(() => m.posts(j).length === 1); await espera(300);
  const unCop = m.taula(j).length === 1 && m.jugat(j).join() === 'NEU';
  diu(be && enviat && arriba && unCop, `${j}, a mitges: l'endemà hi compten els ${r.punts} punts que portava${be && enviat && arriba && unCop ? '' : ' ' + JSON.stringify({ r, enviat, arriba, unCop })}`);
  await p.close();
  if (j in DE_ZERO) await comencaDeZero(m, a, j);
}
// La lliga compta aquests jocs. L'usuari va voler que cada partida del dia (i
// la lliga, cada dilluns) comencés de zero de debò: res de la d'ahir, ni de
// l'acabada ni de la que es va quedar a mitges, no ha de passar a la d'avui.
const DE_ZERO = {
  gofra: "obreDia();return G.queden===20&&!G.fi",
  impremta: "return !partidaDesada()&&localStorage.getItem('impremta-dia')!==diaAvui()&&fetaAvui(diaAvui())===null&&(novaPartida('dia','DIA-'+diaAvui()),!P.fora&&P.total===0)",
  abecedari: "obre('dia');return !R.comencada&&!R.fi&&R.estat.every(e=>!e)&&R.temps===TEMPS",
  colles: "obreDia();return !R.fi&&!R.fets.length&&!R.errors&&punts()===0",
  poble: "obreDia();return !R.fi&&!R.intents.length",
  trencaclosques: "await obreDia();return !G.fi&&G.temps<2&&G.peces.every(q=>q.e==='s')",
  sopa: "obreDia();return !P.fi&&!P.trobades.length&&P.temps<2",
  penjat: "obreDia();return !P.fi&&!P.errors&&!P.lletres.length",
  quadres: "obreDia();return !P.fi&&!P.errors&&P.vals.every(v=>!v)&&P.temps<2",
  estel: "for(let i=0;i<50&&!P;i++)await new Promise(o=>setTimeout(o,100));return P.dia===diaAvui()&&!P.trobades.length&&!P.env",
  lletres: "obreDia();return !P.fi&&P.r===0&&total()===0&&!R().ini",
  encreuats: "obreDia();return !P.fi&&!Object.keys(P.ll).length&&P.temps<2",
  paraula: "obreDia();return !P.fi&&!P.intents.length",
  xifres: "obreDia();return !D.fi&&D.r===1&&!D.punts.length&&!D.ini",
};
async function comencaDeZero(m, a, j) {
  const abans = m.reg.length, p = await a.obre(fitxer(j) + '.html');
  const r = await p.evaluate(async codi => {
    document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); });
    try { return { be: await (0, eval)('(async()=>{' + codi + '})()'), mitges: Object.keys(Records.mitges()).length, pendents: Records.pendents().length }; } catch (e) { return { be: false, mal: String(e) }; }
  }, DE_ZERO[j]);
  await espera(1700);
  const enviades = m.reg.slice(abans).filter(x => x.m === 'POST' || x.m === 'MIG').length;
  diu(r.be && !r.mitges && !r.pendents && !enviades && !m.taula(j, dia(1)).length, `${j}: l'endemà comença de zero${r.be && !r.mitges && !enviades ? '' : ' ' + JSON.stringify({ ...r, enviades })}`);
  await p.close();
}

// unes quantes alhora: gairebé tot és esperar
const feines = [...Object.entries(ESCENES).map(([nom, f]) => [nom, f]), ...Object.keys(FINALS).map(j => ['el joc ' + j, m => joc(m, j)]),
  ...Object.keys(MITGES).map(j => ['a mitges ' + j, m => aMitges(m, j)]), ['a zero estel', async m => { m.avanca(1); await comencaDeZero(m, await m.mobil('NIL'), 'estel'); }]];
const tria = process.argv[2];
const cua = tria ? feines.filter(([n]) => n.includes(tria)) : feines;
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let f; (f = cua.shift());) {
    const m = await mon();
    try { await f[1](m); } catch (e) { diu(false, `${f[0]}: ${String(e).split('\n')[0]}`); }
    if (m.errors.length) diu(false, `${f[0]}: errors de JavaScript: ${m.errors.slice(0, 2).join(' | ')}`);
    await m.tanca();
  }
}));
console.log(linies.join('\n'));
console.log(malament ? `\n${malament} coses malament` : '\nTot bé');
await b.close();
process.exit(malament ? 1 : 0);
