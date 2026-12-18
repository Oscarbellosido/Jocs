// Comprova Els Fils: que tots els temes es puguin muntar i que cada graella
// estigui ben feta (les paraules omplen les 48 caselles sense trepitjar-se ni
// creuar-se, cada lletra toca la següent i la groga travessa la graella), que
// el del dia sigui igual per a tothom, i que es jugui amb el dit: lliscant,
// tocant d'una en una, les paraules curtes, les de fora del tema (i la pista
// de franc), la pista que costa punts, desar i continuar, acabar-lo (les dues
// taules), el missatge per al grup, la pràctica, la pausa, l'avís del concurs
// de Nadal i que hi capiga a 320 px.
//
// El diccionari es llegeix amb fetch: la prova serveix el repositori per
// http, com la de L'Estel.
//
//   node scripts/prova-fils.mjs

import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import http from 'http';
import fs from 'fs';
import { resolve, dirname, extname, join } from 'path';
import { fileURLToPath } from 'url';

const ARREL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TIPUS = { '.html': 'text/html', '.js': 'text/javascript', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.json': 'application/json' };
const servidor = http.createServer((req, res) => {
  const cami = join(ARREL, decodeURIComponent(req.url.split('?')[0]));
  if (!cami.startsWith(ARREL) || !fs.existsSync(cami) || fs.statSync(cami).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TIPUS[extname(cami)] || 'application/octet-stream' });
  fs.createReadStream(cami).pipe(res);
});
await new Promise(r => servidor.listen(0, '127.0.0.1', r));
const URL_JOC = `http://127.0.0.1:${servidor.address().port}/fils.html`;

let malament = 0;
const diu = (be, text) => { if (!be) malament++; console.log(`${be ? '✓' : '✗'} ${text}`); };

// ===== ELS TEMES I LES GRAELLES (sense navegador) =====
{
  const h = fs.readFileSync(resolve(ARREL, 'fils.html'), 'utf8');
  const temes = h.slice(h.indexOf('const TEMES='), h.indexOf('// ===== LES REGLES'));
  const regles = h.slice(h.indexOf('// ==REGLES=='), h.indexOf('// ==FI REGLES=='));
  const { TEMES, fesFils, pla, quadrat, tocaA, N, COLS, FILES, puntsDe } =
    new Function(temes + regles + ';return {TEMES,fesFils,pla,quadrat,tocaA,N,COLS,FILES,puntsDe};')();
  const mal = [];
  TEMES.forEach((T, i) => {
    if (pla(T.f).length < 7) mal.push(T.f + ': la groga ha de tenir 7 lletres o més');
    if (new Set(T.w.map(pla)).size !== T.w.length) mal.push(T.f + ': paraules repetides');
    if (T.w.some(w => pla(w).length < 4)) mal.push(T.f + ': paraules de menys de 4 lletres');
  });
  let graelles = 0, mides = [];
  for (let i = 0; i < TEMES.length; i++) for (let s = 1; s <= 30; s++) {
    const F = fesFils(i, 'PROVA-' + s);
    if (!F) { mal.push(TEMES[i].f + ' no es pot muntar amb la llavor ' + s); continue; }
    graelles++; mides.push(F.ws.length);
    const vistes = new Set(), quadrats = new Set();
    for (const o of F.ws) {
      if (o.c.length !== o.w.length || o.w.length < 4) mal.push(o.b + ': llarg');
      o.c.forEach((x, k) => {
        if (vistes.has(x)) mal.push(o.b + ': trepitja una altra paraula');
        vistes.add(x);
        if (F.g[x] !== o.w[k]) mal.push(o.b + ': la lletra no hi és');
        if (k) {
          if (!tocaA(o.c[k - 1], x)) mal.push(o.b + ': dues lletres que no es toquen');
          const q = quadrat(o.c[k - 1], x);
          if (q >= 0) { if (quadrats.has(q)) mal.push(o.b + ': es creua'); quadrats.add(q); }
        }
      });
      if (!TEMES[i].w.map(pla).includes(o.w) && o.w !== pla(TEMES[i].f)) mal.push(o.b + ': no és del tema');
    }
    if (vistes.size !== N) mal.push(TEMES[i].f + ': queden caselles buides');
    const f = F.ws.filter(o => o.fil);
    if (f.length !== 1) mal.push(TEMES[i].f + ': no hi ha una sola groga');
    else {
      const cs = f[0].c.map(x => x % COLS), rs = f[0].c.map(x => Math.floor(x / COLS));
      if (!((cs.includes(0) && cs.includes(COLS - 1)) || (rs.includes(0) && rs.includes(FILES - 1)))) mal.push(TEMES[i].f + ': la groga no travessa');
    }
  }
  diu(!mal.length, `els ${TEMES.length} temes, 30 graelles de cadascun (${graelles}): les paraules omplen les ${N} caselles sense trepitjar-se ni creuar-se, cada lletra toca la següent i la groga travessa la graella (de ${Math.min(...mides)} a ${Math.max(...mides)} paraules)` + (mal.length ? ' ' + [...new Set(mal)].slice(0, 5).join(' · ') : ''));
  diu(puntsDe(0, 0) === 1000 && puntsDe(2, 0) === 800 && puntsDe(2, 3) === 900 && puntsDe(1, 6) === 1000 && puntsDe(20, 0) === 100,
    'punts: 1.000, 100 menys per pista, cada tres paraules de fora en paguen una, i com a molt en queden 100');
}

// ===== AL NAVEGADOR =====
const b = await chromium.launch();
const errors = [], enviats = [];
const obre = async (data, { w = 390, h = 800, neteja = false, ctx = null } = {}) => {
  ctx = ctx || await b.newContext({ viewport: { width: w, height: h }, hasTouch: true });
  await ctx.route('**/jocs-records*/**', r => {
    const q = r.request();
    if (q.method() === 'POST') {
      const cos = JSON.parse(q.postData() || '{}'); enviats.push({ url: q.url(), ...cos });
      return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ posicio: 1, top: [{ n: cos.nom, p: cos.punts, t: 1 }] }) });
    }
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' });
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(String(e)));
  await p.clock.setFixedTime(new Date(data + 'T10:00:00+01:00'));
  await p.goto(URL_JOC);
  if (neteja) { await p.evaluate(() => { localStorage.clear(); localStorage.setItem('jugador', 'TST'); }); await p.reload(); }
  await p.waitForFunction(() => DIC instanceof Set, null, { timeout: 20000 });
  await p.evaluate(() => { document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }); paused = false; });
  return { ctx, p };
};
// on és el centre d'una casella, a la pantalla
const centreDe = (p, x) => p.evaluate(x => { const r = document.getElementById('c').getBoundingClientRect(); return [r.left + (x % COLS + .5) * CS, r.top + (Math.floor(x / COLS) + .5) * CS]; }, x);
// lliscar el dit per unes caselles
async function llisca(p, cs) {
  let [x, y] = await centreDe(p, cs[0]);
  await p.mouse.move(x, y); await p.mouse.down();
  for (const c of cs.slice(1)) { [x, y] = await centreDe(p, c); await p.mouse.move(x, y, { steps: 6 }); }
  await p.mouse.up(); await p.waitForTimeout(60);
}
// tocar unes caselles d'una en una
async function toca(p, cs) { for (const c of cs) { const [x, y] = await centreDe(p, c); await p.mouse.click(x, y); await p.waitForTimeout(30); } }
const estat = p => p.evaluate(() => ({ trobades: P.trobades.length, n: P.ws.length, extres: P.extres.slice(), usades: P.usades, fi: P.fi, ara: cami_.length, lider: document.getElementById('lider').textContent }));
// una paraula del diccionari que es pugui fer a la graella i no sigui del tema
const busca = p => p.evaluate(() => {
  const pref = new Set(); for (const w of DIC) if (w.length <= 7) for (let k = 1; k <= w.length; k++) pref.add(w.slice(0, k));
  const tema = new Set(P.ws.map(o => o.w).concat(P.altres));
  let trobat = null;
  const dfs = (cami) => {
    if (trobat) return;
    const w = cami.map(x => P.g[x]).join('');
    if (!pref.has(w)) return;
    if (w.length >= 4 && DIC.has(w) && !tema.has(w) && !P.extres.includes(w)) { trobat = cami.slice(); return; }
    if (w.length >= 7) return;
    for (const y of VEI[cami[cami.length - 1]]) if (!cami.includes(y) && !ocupada(y)) { cami.push(y); dfs(cami); cami.pop(); }
  };
  for (let x = 0; x < N && !trobat; x++) if (!ocupada(x)) dfs([x]);
  return trobat;
});

// el del dia, igual per a tothom
{
  const { ctx, p } = await obre('2026-12-18', { neteja: true });
  const { ctx: c2, p: p2 } = await obre('2026-12-18', { neteja: true });
  const a = await p.evaluate(() => { obreDia(); return { g: P.g, n: P.n, t: P.t, menu: true }; });
  const a2 = await p2.evaluate(() => { obreDia(); return { g: P.g, n: P.n }; });
  diu(a.n === 1 && a.g === a2.g && a.t === "Abriga't bé", `el #1 és el del 18 de desembre del 2026 i la graella és la mateixa a tots els mòbils («${a.t}»)`);
  await c2.close();
  const dies = await p.evaluate(() => { const v = []; for (let n = 1; n <= 60; n++) v.push(fesFils(temaDe(n), 'FILS-' + n).t); return v; });
  diu(new Set(dies.slice(0, 50)).size === 50 && dies[6] === 'Pica fort' && dies[7] === 'A taula, que es refreda' && dies[19] === 'Amb sorpresa i fava',
    'cada dia surt un altre tema, i els de Nadal i Reis van al seu dia (el tió el 24, el dinar el 25, el tortell el 6 de gener)');

  // lliscant el dit per una paraula del tema
  const w0 = await p.evaluate(() => { const i = P.ws.findIndex(o => !o.fil); return { c: P.ws[i].c, b: P.ws[i].b }; });
  await llisca(p, w0.c);
  let e = await estat(p);
  diu(e.trobades === 1 && e.ara === 0, `lliscant el dit per ${w0.b}, la troba`);
  // la mateixa paraula però al revés no és res
  await llisca(p, w0.c.slice().reverse());
  diu((await estat(p)).trobades === 1, 'les lletres d\'una paraula ja trobada no es poden tornar a fer servir');
  // tocant d'una en una, i un altre cop l'última per enviar
  const fil = await p.evaluate(() => { const o = P.ws.find(o => o.fil); return { c: o.c, b: o.b }; });
  await toca(p, fil.c);
  e = await estat(p);
  diu(e.trobades === 1 && e.ara === fil.c.length, `tocant les lletres d'una en una es van afegint (${e.ara})`);
  await toca(p, [fil.c[fil.c.length - 1]]);
  e = await estat(p);
  diu(e.trobades === 2 && /FIL/.test(e.lider), `i tocant l'última un altre cop, s'envia: és la groga (${fil.b}, «${e.lider}»)`);
  // massa curta
  const lliures = await p.evaluate(() => { const o = P.ws.find((o, k) => !P.trobades.includes(k)); return o.c.slice(0, 3); });
  await llisca(p, lliures);
  e = await estat(p);
  diu(e.trobades === 2 && /curta/.test(e.lider), 'tres lletres no valen: massa curta');

  // tres paraules de fora del tema: una pista de franc
  const ex = [];
  for (let k = 0; k < 3; k++) { const c = await busca(p); if (!c) break; ex.push(c); await llisca(p, c); }
  e = await estat(p);
  const boto = await p.evaluate(() => document.getElementById('b-pista').textContent);
  diu(ex.length === 3 && e.extres.length === 3 && e.trobades === 2 && /de franc/.test(boto),
    `les paraules que existeixen però no són del tema no fan res a la graella i, cada tres, una pista de franc (${e.extres.join(', ')}; «${boto}»)`);
  await llisca(p, ex[0]);
  diu((await estat(p)).extres.length === 3, 'una paraula de fora que ja tenies no torna a comptar');
  // una que no existeix
  const inventada = await p.evaluate(() => {
    for (let x = 0; x < N; x++) for (const y of VEI[x]) for (const z of VEI[y]) for (const t of VEI[z]) {
      const c = [x, y, z, t]; if (new Set(c).size < 4 || c.some(ocupada)) continue;
      const w = c.map(q => P.g[q]).join(''); if (!DIC.has(w) && !P.ws.some(o => o.w === w)) return c;
    } return null;
  });
  await llisca(p, inventada);
  e = await estat(p);
  diu(e.extres.length === 3 && /diccionari/.test(e.lider), `una que no existeix no compta («${e.lider}»)`);

  // la pista: la de franc, i una segona que diu l'ordre i costa punts
  await p.click('#b-pista');
  let pi = await p.evaluate(() => ({ pista: P.pista, usades: P.usades, punts: puntsDe(P.usades, P.extres.length) }));
  diu(pi.pista && !pi.pista.ordre && pi.usades === 1 && pi.punts === 1000, 'la pista encercla una paraula que falta, i aquesta era de franc (1.000 punts)');
  await p.click('#b-pista');
  pi = await p.evaluate(() => ({ pista: P.pista, usades: P.usades, punts: puntsDe(P.usades, P.extres.length) }));
  diu(pi.pista.ordre && pi.usades === 2 && pi.punts === 900, 'una altra pista diu l\'ordre de les lletres i costa 100 punts (900)');
  // la paraula de la pista
  await llisca(p, await p.evaluate(() => P.ws[P.pista.i].c));
  diu(await p.evaluate(() => P.pista === null && P.trobades.length === 3), 'trobant la paraula de la pista, la pista se\'n va');

  // desar i continuar
  await p.reload(); await p.waitForFunction(() => DIC instanceof Set);
  await p.evaluate(() => { document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }); paused = false; });
  const menu = await p.evaluate(() => document.getElementById('msg').textContent);
  await p.click('#m-dia');
  e = await estat(p);
  diu(/CONTINUA EL D'AVUI/.test(menu) && e.trobades === 3 && e.extres.length === 3 && e.usades === 2, 'tornant a entrar, el menú diu CONTINUA i la partida és on era');
  diu(/no compta per al concurs de Nadal/.test(menu), 'durant el concurs de Nadal, el menú diu que no hi compta');

  // acabar-lo
  enviats.length = 0;
  const falten = await p.evaluate(() => P.ws.map((o, k) => k).filter(k => !P.trobades.includes(k)).map(k => P.ws[k].c));
  for (const c of falten) await llisca(p, c);
  await p.waitForTimeout(1700);
  const fi = await p.evaluate(() => ({ fi: P.fi, text: document.getElementById('msg').textContent, comparteix: textCompartir(), ws: P.ws.map(o => o.w) }));
  // la taula del final: si demana les inicials (ja escrites), D'ACORD
  for (let k = 0; k < 40 && !await p.$('#rec-ok'); k++) await p.waitForTimeout(100);
  if (await p.$('#rec-ok')) await p.click('#rec-ok');
  await p.waitForFunction(() => document.getElementById('taula') && !document.getElementById('taula').textContent.startsWith('…'), null, { timeout: 8000 });
  const dia = enviats.find(x => /fils_dia\/2026-12-18/.test(x.url)), sempre = enviats.find(x => /records\/fils$/.test(x.url));
  diu(fi.fi && /TEMA RESOLT/.test(fi.text) && /900 punts/.test(fi.text), 'trobant-les totes, el tema és resolt i surten els punts (900)');
  diu(dia && dia.punts === 900 && sempre && sempre.punts === 1, `va a la taula d'avui (${dia && dia.punts}) i a la de temes resolts (${sempre && sempre.punts})`);
  diu(!fi.ws.some(w => fi.comparteix.toUpperCase().includes(w)) && /🟡/.test(fi.comparteix) && /💡/.test(fi.comparteix),
    'el que s\'envia al grup diu en quin ordre les has trobat i les pistes, sense cap paraula');
  await p.reload(); await p.waitForFunction(() => DIC instanceof Set);
  diu(/EL D'AVUI: FET/.test(await p.evaluate(() => document.getElementById('msg').textContent)), 'acabat, el menú diu que el d\'avui ja és fet');

  // la pràctica
  enviats.length = 0;
  await p.evaluate(() => { document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }); paused = false; });
  await p.click('#m-prac');
  const pr = await p.evaluate(() => ({ m: mode, ti: P.ti, avui: temaDe(numero), nom: document.getElementById('nom').textContent }));
  for (const c of await p.evaluate(() => P.ws.map(o => o.c))) await llisca(p, c);
  await p.waitForTimeout(2000);
  diu(pr.m === 'practica' && pr.ti !== pr.avui && /PRÀCTICA/.test(pr.nom) && !enviats.some(x => /fils/.test(x.url)), 'la pràctica és un altre tema i no va a cap taula');

  // la pausa (la P de mentida del botó del marcador)
  await p.evaluate(() => { hideMsg(); document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p' })); });
  const pa = await p.evaluate(() => ({ paused, tapa: getComputedStyle(document.getElementById('pausa')).display }));
  await p.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p' })));
  diu(pa.paused && pa.tapa === 'flex' && !(await p.evaluate(() => paused)), 'la pausa tapa la graella, i es torna a engegar');
  await ctx.close();
}

// hi cap a totes les mides
for (const [w, h] of [[320, 568], [360, 640], [390, 844]]) {
  const { ctx, p } = await obre('2026-12-19', { w, h, neteja: true });
  const m = await p.evaluate(() => {
    obreDia();
    const dins = el => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + .5 && r.top >= 0 && r.bottom <= innerHeight + .5; };
    return { c: dins(document.getElementById('c')), pista: dins(document.getElementById('b-pista')), clau: dins(document.getElementById('clau')),
      cs: CS, scroll: document.documentElement.scrollHeight > innerHeight + 1, ajuda: dins(document.querySelector('#wrap>small')) };
  });
  diu(m.c && m.pista && m.clau && m.ajuda && !m.scroll && m.cs >= 30, `a ${w}×${h} hi cap tot (caselles de ${m.cs} px)`);
  await ctx.close();
}

diu(!errors.length, 'cap error de JavaScript' + (errors.length ? ': ' + errors.slice(0, 2).join(' · ') : ''));
await b.close(); servidor.close();
console.log(malament ? `\n${malament} coses malament` : '\nEls Fils, bé');
process.exit(malament ? 1 : 0);
