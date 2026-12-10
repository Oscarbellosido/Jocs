// Comprova La Paraula Amagada: els colors (també amb lletres repetides), que
// la paraula del dia sigui la mateixa per a tothom i no se'n repeteixi cap
// fins que no han sortit totes, i que es jugui tocant: lletres, esborrar, la
// paraula que no existeix (no gasta cap intent), la repetida, els colors del
// tauler i del teclat, guanyar (les dues taules), perdre (0 per a la taula
// del dia), desar i continuar, la pràctica (no compta), el teclat de
// l'ordinador (la P s'escriu), l'avís del concurs de Nadal i que hi capiga a
// 320 px.
//
// El diccionari es llegeix amb fetch: la prova serveix el repositori per
// http, com la de L'Estel.
//
//   node scripts/prova-paraula.mjs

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
const URL_JOC = `http://127.0.0.1:${servidor.address().port}/paraula.html`;

let malament = 0;
const diu = (be, text) => { if (!be) malament++; console.log(`${be ? '✓' : '✗'} ${text}`); };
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
// tocar el teclat de la pantalla
const escriu = async (p, w) => { for (const c of w) await p.click(`#teclat [data-l="${c}"]`); };
const envia = async p => { await p.click('#b-envia'); await p.waitForTimeout(100); };
const espera = p => p.waitForFunction(() => !ocupat, null, { timeout: 5000 });
// la taula del final: si demana les inicials (ja escrites), D'ACORD
const taula = async p => {
  for (let k = 0; k < 40 && !await p.$('#rec-ok'); k++) await p.waitForTimeout(100);
  if (await p.$('#rec-ok')) await p.click('#rec-ok');
  await p.waitForFunction(() => document.getElementById('taula') && !document.getElementById('taula').textContent.startsWith('…'), null, { timeout: 8000 });
};
const estat = p => p.evaluate(() => ({ intents: P.intents.slice(), ara: P.ara, fi: P.fi, guanyat: P.guanyat, sol: P.sol,
  lider: document.getElementById('lider').textContent, msg: document.getElementById('msg').style.display === 'block' ? document.getElementById('msg').innerText : '' }));
// una paraula del diccionari que no comparteixi cap lletra amb aquesta (o la que en comparteixi menys)
const llunyana = (p, sol, n = 0) => p.evaluate(([sol, n]) => {
  const v = SOLS.filter(w => w !== sol).sort((a, c) => [...a].filter(l => sol.includes(l)).length - [...c].filter(l => sol.includes(l)).length || a.localeCompare(c));
  return v[n];
}, [sol, n]);

// ===== LES REGLES =====
{
  const { ctx, p } = await obre('2026-12-10', { neteja: true });
  const r = await p.evaluate(() => {
    const L = SOLS.length, tanda1 = Array.from({ length: L }, (_, i) => paraulaDe(i + 1)), dues = Array.from({ length: 2 * L + 5 }, (_, i) => paraulaDe(i + 1));
    return {
      colors: [colors('serra', 'error'), colors('amiga', 'aaaaa'), colors('serra', 'serra'), colors('carta', 'tasca'), colors('força', 'forca')].map(c => c.join('')).join(' '),
      be: SOLS.every(w => /^[a-zç]{5}$/.test(w)) && new Set(SOLS).size === L && [...BE.values()].every(w => [...w].length === 5),
      n: L, totes: new Set(tanda1).size === L, seguides: dues.some((w, i) => i && w === dues[i - 1]),
      igual: paraulaDe(1) === paraulaDe(1), n1: numeroDe('2026-12-10'), avui: P.sol === paraulaDe(1),
      punts: [puntsDe(true, 1), puntsDe(true, 3), puntsDe(true, 6), puntsDe(false, 6)].join(),
      dic: DIC.size, dicTe: DIC.has('cases') && DIC.has('menjo') && !DIC.has('zzzzz') && SOLS.every(w => DIC.has(w)),
    };
  });
  diu(r.colors === '11200 20002 22222 12012 22202', `els colors van com toca, també amb lletres repetides (${r.colors})`);
  diu(r.be && r.n > 600, `${r.n} paraules que poden sortir, totes de cinc lletres i sense repetir-ne cap`);
  diu(r.totes && !r.seguides, 'no en surt cap dues vegades fins que no han sortit totes, ni la mateixa dos dies seguits entre tanda i tanda');
  diu(r.igual && r.n1 === 1 && r.avui, 'la #1 és la del 10 de desembre del 2026, i la paraula del dia és la mateixa per a tothom');
  diu(r.punts === '600,400,100,0', `punts: 600 al primer intent, 100 menys per cada intent de més, i 0 si no la trobes (${r.punts})`);
  diu(r.dicTe && r.dic > 5000, `es poden provar totes les formes del diccionari (${r.dic}), amb plurals i verbs (CASES, MENJO)`);
  await ctx.close();
}

// ===== JUGAR LA D'AVUI TOCANT =====
let ctxDia;
{
  const { ctx, p } = await obre('2026-12-10', { neteja: true });
  ctxDia = ctx;
  const menu = await p.evaluate(() => document.getElementById('msg').innerText);
  diu(/concurs de Nadal/.test(menu), 'el menú diu que no compta per al concurs de Nadal');
  await p.click('#m-dia'); await p.waitForTimeout(100);
  let s = await estat(p);
  const sol = s.sol;
  // escriure i esborrar
  await escriu(p, 'abc'); await p.click('#b-esborra');
  s = await estat(p);
  diu(s.ara === 'ab', `es toquen les lletres i ⌫ esborra l'última (${s.ara})`);
  await p.click('#b-esborra'); await p.click('#b-esborra');
  // curta
  await escriu(p, 'cas'); await envia(p);
  s = await estat(p);
  diu(!s.intents.length && /Falten 2 lletres/.test(s.lider), `amb tres lletres no envia res («${s.lider}»)`);
  await p.click('#b-esborra'); await p.click('#b-esborra'); await p.click('#b-esborra');
  // inventada
  await escriu(p, 'zxzxz'); await envia(p);
  s = await estat(p);
  diu(!s.intents.length && /no és al diccionari/.test(s.lider) && s.ara === 'zxzxz' && await p.evaluate(() => document.getElementById('avis').classList.contains('si')), `una paraula que no existeix no gasta cap intent, i ho diu gros a sobre del tauler («${s.lider}»)`);
  for (let i = 0; i < 5; i++) await p.click('#b-esborra');
  // una de bona que no és
  const w1 = await llunyana(p, sol, 0);
  await escriu(p, w1.slice(0, 4));
  const apagat = await p.evaluate(() => document.getElementById('b-envia').classList.contains('llest'));
  await escriu(p, w1.slice(4));
  const ences = await p.evaluate(() => document.getElementById('b-envia').classList.contains('llest'));
  diu(!apagat && ences, 'ENVIA s\'encén i batega quan ja hi ha les cinc lletres (l\'usuari no el veia)');
  await envia(p); await espera(p);
  s = await estat(p);
  const r = await p.evaluate(w => {
    const f = document.querySelectorAll('#tauler .fila')[0], c = colors(P.sol, w);
    const tauler = [...f.children].every((el, i) => el.textContent === w[i] && el.classList.contains(['no', 'hi', 'si'][c[i]]));
    const teclat = [...w].every((l, i) => { const bt = document.querySelector(`#teclat [data-l="${l}"]`); return bt.className === ['no', 'hi', 'si'][Math.max(...[...w].map((x, j) => x === l ? c[j] : -1))]; });
    return { tauler, teclat, intent: document.getElementById('intent').textContent };
  }, w1);
  diu(s.intents.length === 1 && r.tauler && r.teclat && r.intent === '2/6', `${w1.toUpperCase()}: les caselles i el teclat surten amb els colors de debò, i ja és l'intent ${r.intent}`);
  // la mateixa altra vegada
  await escriu(p, w1); await envia(p);
  s = await estat(p);
  diu(s.intents.length === 1 && /ja l'has provada/.test(s.lider), 'la mateixa paraula dues vegades no gasta cap intent');
  for (let i = 0; i < 5; i++) await p.click('#b-esborra');
  // el teclat de l'ordinador: la P s'escriu
  const w2 = await p.evaluate(s => SOLS.find(w => w.includes('p') && w !== s), sol);
  await p.keyboard.type(w2);
  s = await estat(p);
  const pausat = await p.evaluate(() => paused);
  diu(s.ara === w2 && !pausat, `també s'escriu amb el teclat de l'ordinador, i la P s'escriu (${s.ara})`);
  await p.keyboard.press('Enter'); await espera(p);
  // i la bona: guanyar al tercer
  enviats.length = 0;
  await escriu(p, sol); await envia(p); await espera(p);
  await taula(p);
  s = await estat(p);
  const dia = enviats.find(e => /paraula_dia\/2026-12-10/.test(e.url)), sempre = enviats.find(e => /records\/paraula$/.test(e.url));
  diu(s.fi && s.guanyat && /L'HAS TROBADA/.test(s.msg) && /400 punts/.test(s.msg), 'endevinant-la al tercer intent, la partida s\'acaba amb 400 punts');
  diu(dia && dia.punts === 400 && sempre && sempre.punts === 1, `va a la taula d'avui (${dia && dia.punts}) i a les paraules endevinades (${sempre && sempre.punts})`);
  diu(/🎄/.test(s.msg), 'el quadre del final també diu que no compta per al concurs de Nadal');
  const tx = await p.evaluate(() => textCompartir());
  diu(/^La Paraula Amagada #1 · 3\/6\n/.test(tx) && !tx.toLowerCase().includes(sol) && tx.split('\n').length === 4, 'el que s\'envia al grup són els colors, mai la paraula');
  // tornant-hi, ja és feta i no es torna a enviar
  enviats.length = 0;
  await p.reload(); await p.waitForTimeout(500);
  const m2 = await p.evaluate(() => document.getElementById('msg').innerText);
  diu(/EN 3 DE 6/.test(m2), 'tornant-hi, el menú diu que la d\'avui ja és feta (en 3 de 6)');
  await p.evaluate(() => { document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }); });
  await p.click('#m-dia'); await p.waitForTimeout(800);
  diu(!enviats.some(e => e.url.includes('paraula')), 'i no es torna a enviar a cap taula');
}

// ===== DESAR I CONTINUAR, I PERDRE =====
{
  const { ctx, p } = await obre('2026-12-11', { ctx: ctxDia });
  await p.click('#m-dia'); await p.waitForTimeout(100);
  let s = await estat(p);
  diu(s.sol === await p.evaluate(() => paraulaDe(2)) && !s.intents.length, "l'endemà hi ha una altra paraula (#2)");
  const ws = [];
  for (let i = 0; i < 6; i++) ws.push(await llunyana(p, s.sol, i));
  await escriu(p, ws[0]); await envia(p); await espera(p);
  await escriu(p, ws[1].slice(0, 3));
  await p.reload(); await p.waitForFunction(() => DIC instanceof Set);
  await p.evaluate(() => { document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }); paused = false; });
  const m = await p.evaluate(() => document.getElementById('msg').innerText);
  await p.click('#m-dia'); await p.waitForTimeout(100);
  s = await estat(p);
  diu(/CONTINUA LA D'AVUI/.test(m) && s.intents.join() === ws[0] && s.ara === ws[1].slice(0, 3), 'tancant i tornant-hi, continua on era (els intents i el que estaves escrivint)');
  for (let i = 0; i < 3; i++) await p.click('#b-esborra');
  enviats.length = 0;
  for (let i = 1; i < 6; i++) { await escriu(p, ws[i]); await envia(p); await espera(p); }
  await taula(p);
  s = await estat(p);
  const dia = enviats.find(e => /paraula_dia\/2026-12-11/.test(e.url));
  diu(s.fi && !s.guanyat && /NO L'HAS TROBADA/.test(s.msg) && s.msg.includes(await p.evaluate(() => nomBe(P.sol))), 'al sisè intent fallat s\'acaba, i diu quina era');
  diu(dia && dia.punts === 0 && !enviats.some(e => /records\/paraula$/.test(e.url)), 'perdent, a la taula d\'avui hi va un 0 (també és haver-hi jugat) i a les endevinades, res');
  const st = await p.evaluate(() => stats);
  diu(st.jugades === 2 && st.guanyades === 1 && st.ratxa === 0 && st.dist[2] === 1, `les estadístiques: ${st.guanyades} de ${st.jugades}, ratxa ${st.ratxa}`);
  // la pràctica
  enviats.length = 0;
  await p.evaluate(() => obrePractica(true));
  s = await estat(p);
  diu(s.sol !== await p.evaluate(() => paraulaDe(2)) && /PRÀCTICA/.test(await p.evaluate(() => document.getElementById('tema').textContent)), 'la pràctica és una altra paraula');
  await escriu(p, s.sol); await envia(p); await espera(p); await p.waitForTimeout(1800);
  s = await estat(p);
  diu(s.fi && s.guanyat && !enviats.length && /no compten/.test(s.msg), 'i no va a cap taula');
  // l'Escape fa pausa
  await p.evaluate(() => { hideMsg(); });
  await p.keyboard.press('Escape');
  const pz = await p.evaluate(() => paused && document.getElementById('pausa').style.display === 'flex');
  await p.keyboard.press('Escape');
  diu(pz && !(await p.evaluate(() => paused)), 'Escape fa pausa i la torna a treure');
  await ctx.close();
}

// ===== EL DICCIONARI QUE TARDA =====
// L'usuari va escriure SERRA i ENVIA el primer dia i no va passar res: el
// diccionari encara baixava, i el joc només ho deia uns segons a la ratlla
// de dalt. Ara s'espera i l'envia sol, i si no arriba en 4 s, l'accepta.
for (const [retard, quan] of [[1500, 'quan arriba'], [15000, 'als 4 segons, sense esperar-lo més']]) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true });
  await ctx.route('**/jocs-records*/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' }));
  await ctx.route('**/dades/formes.txt', async r => { await new Promise(x => setTimeout(x, retard)); try { await r.continue(); } catch (e) {} });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(String(e)));
  await p.clock.setFixedTime(new Date('2026-12-13T10:00:00+01:00'));
  await p.goto(URL_JOC);
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('jugador', 'TST'); document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }); paused = false; });
  await p.click('#m-dia');
  const sol = await p.evaluate(() => P.sol), w = await llunyana(p, sol, 0);
  await escriu(p, w); await p.click('#b-envia'); await p.waitForTimeout(200);
  const abans = await p.evaluate(() => ({ dic: DIC === undefined, avis: document.getElementById('avis').classList.contains('si') && document.getElementById('avis').textContent }));
  await escriu(p, 'a');   // mentre comprova, no es pot escriure
  await p.waitForFunction(() => P.intents.length === 1, null, { timeout: 8000 }).catch(() => {});
  await p.waitForFunction(() => !ocupat, null, { timeout: 5000 }).catch(() => {});
  const despres = await p.evaluate(() => ({ intents: P.intents.slice(), ara: P.ara }));
  diu(abans.dic && /Comprovant/.test(abans.avis) && despres.intents.join() === w && despres.ara === '',
    `prement ENVIA mentre el diccionari encara baixa, diu «${abans.avis}» a sobre del tauler i l'envia sol ${quan}`);
  await ctx.close();
}

// ===== FORA DEL CONCURS NO EN DIU RES =====
{
  const { ctx, p } = await obre('2026-12-27', { neteja: true });
  const m = await p.evaluate(() => document.getElementById('msg').innerText);
  diu(!/concurs de Nadal/.test(m), 'acabat el concurs de Nadal, el menú ja no en diu res');
  await ctx.close();
}

// ===== A 320 PX =====
{
  const { ctx, p } = await obre('2026-12-12', { w: 320, h: 568, neteja: true });
  await p.click('#m-dia'); await p.waitForTimeout(200);
  const r = await p.evaluate(() => {
    const c = document.querySelector('.casella').getBoundingClientRect(), t = document.getElementById('teclat').getBoundingClientRect();
    const bts = [...document.querySelectorAll('#teclat button')].map(x => x.getBoundingClientRect());
    const hud = document.getElementById('hud');
    return { c: c.width, dins: t.bottom <= innerHeight && t.right <= innerWidth, ample: Math.min(...bts.map(x => x.width)), alt: Math.min(...bts.map(x => x.height)),
      scroll: document.documentElement.scrollWidth <= innerWidth, hud: hud.scrollWidth <= hud.clientWidth + 1,
      tauler: document.getElementById('tauler').getBoundingClientRect().bottom <= t.top };
  });
  diu(r.dins && r.scroll && r.hud && r.tauler && r.c >= 30 && r.ample >= 24 && r.alt >= 40,
    `a 320 px hi cap tot: caselles de ${r.c} px, tecles de ${Math.round(r.ample)} × ${Math.round(r.alt)} px, i el marcador en una ratlla`);
  await ctx.close();
}

diu(errors.length === 0, errors.length ? 'error de JavaScript: ' + errors[0] : 'cap error de JavaScript');
console.log(malament ? `\n${malament} coses malament` : '\nLa Paraula Amagada, bé');
await b.close(); servidor.close();
process.exit(malament ? 1 : 0);
