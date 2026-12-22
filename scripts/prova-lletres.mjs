// Comprova Les Lletres: que les lletres del dia siguin iguals per a tothom i
// estiguin ben fetes (nou, de 3 a 5 vocals, sense Q), que gairebé sempre es
// pugui fer una paraula llarga, i que es jugui tocant: fer paraules, les que
// no valen, treure lletres, barrejar, PROU (que pregunta), el rellotge que no
// s'atura (ni tancant l'app), el resum de cada ronda, el final amb les dues
// taules, desar i continuar, la pràctica i que hi capiga a 320 px.
//
//   node scripts/prova-lletres.mjs
//
// Serveix el repositori per http: el diccionari es llegeix amb fetch.

import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import http from 'http';
import { readFileSync } from 'fs';
import { resolve, dirname, extname } from 'path';
import { fileURLToPath } from 'url';

const ARREL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const srv = http.createServer((q, r) => {
  try {
    const f = resolve(ARREL, '.' + decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(ARREL)) throw 0;
    r.writeHead(200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.txt': 'text/plain', '.png': 'image/png' }[extname(f)] || 'application/octet-stream' });
    r.end(readFileSync(f));
  } catch { r.writeHead(404); r.end(); }
}).listen(0);
const URL = 'http://localhost:' + srv.address().port + '/lletres.html';

let malament = 0;
function diu(be, text) { if (!be) malament++; console.log(`${be ? '✓' : '✗'} ${text}`); }

const b = await chromium.launch();
async function obre({ w = 320, h = 568, dia = '2026-12-22T10:00:00', abans } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  const enviats = [];
  await ctx.route('**/jocs-records*/**', r => {
    const q = r.request();
    if (q.method() === 'POST') enviats.push({ url: q.url(), cos: JSON.parse(q.postData() || '{}') });
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: q.method() === 'POST' ? '{"ok":true,"posicio":1}' : '[]' });
  });
  const p = await ctx.newPage();
  const errors = []; p.on('pageerror', e => errors.push(String(e)));
  await p.clock.install({ time: new Date(dia) });
  // (només la primera vegada: en recarregar la pàgina no s'ha de tornar a posar)
  await p.addInitScript(a => { if (sessionStorage.getItem('__fet')) return; sessionStorage.setItem('__fet', '1'); localStorage.setItem('jugador', 'TST'); localStorage.setItem('jocs-primer', '0'); if (a) for (const [k, v] of Object.entries(a)) localStorage.setItem(k, v); }, abans || null);
  await p.goto(URL);
  await p.evaluate(() => dicPromesa);
  return { ctx, p, errors, enviats };
}
const toca = (p, sel) => p.evaluate(s => document.querySelector(s).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), sel);
// fa una paraula tocant les fitxes
async function fes(p, w) {
  for (const l of w) {
    const i = await p.evaluate(l => { const r = R(); return r.ls.findIndex((x, k) => x === l && !P.ara.includes(k)); }, l);
    if (i < 0) return false;
    await toca(p, '#fitxes .fitxa[data-i="' + i + '"]');
  }
  return true;
}

// ===== LES REGLES =====
{
  const { ctx, p, errors } = await obre();
  const r = await p.evaluate(() => {
    const VOC = 'aeiou';
    let mal = 0, ambQ = 0, vocals = {}, iguals = true, llargs = [];
    for (let n = 1; n <= 120; n++) {
      const rs = rondesDe(n);
      if (JSON.stringify(rs) !== JSON.stringify(rondesDe(n))) iguals = false;
      for (const ls of rs) {
        const v = ls.filter(l => VOC.includes(l)).length;
        vocals[v] = (vocals[v] || 0) + 1;
        if (ls.length !== 9 || v < 3 || v > 5) mal++;
        if (ls.includes('q')) ambQ++;
        if (n <= 40) llargs.push(millorsDe(ls).n);
      }
    }
    llargs.sort((a, b) => a - b);
    return { mal, ambQ, vocals, iguals, mitjana: llargs.reduce((a, b) => a + b, 0) / llargs.length, minim: llargs[0],
      p9: puntsDe('caminants'), p5: puntsDe('camin'), p0: puntsDe(''), cab: caben('casa', ['c', 'a', 's', 'x']), cab2: caben('cami', ['c', 'a', 'm', 'i']),
      diferents: JSON.stringify(rondesDe(1)) !== JSON.stringify(rondesDe(2)) };
  });
  diu(r.mal === 0 && r.ambQ === 0 && r.iguals && r.diferents,
    `les lletres de 120 dies: sempre nou, de 3 a 5 vocals (${JSON.stringify(r.vocals)}), cap Q, iguals cada vegada i diferents cada dia`);
  diu(r.mitjana >= 7.5 && r.minim >= 5, `amb aquestes lletres sempre es pot fer una paraula llarga: de mitjana ${r.mitjana.toFixed(1)} lletres, com a mínim ${r.minim}`);
  diu(r.p9 === 18 && r.p5 === 5 && r.p0 === 0 && !r.cab && r.cab2, 'els punts: una per lletra, la de nou 18; i cada lletra només es pot fer servir tantes vegades com surt');
  diu(!errors.length, 'sense errors de JavaScript' + (errors.length ? ': ' + errors[0] : ''));
  await ctx.close();
}

// ===== JUGAR =====
{
  const { ctx, p, errors, enviats } = await obre();
  const menu = await p.evaluate(() => document.getElementById('msg').innerText);
  diu(/LES LLETRES D'AVUI/.test(menu) && /#1/.test(menu) && /no compta per al concurs de Nadal/.test(menu), 'el menú: les d\'avui (#1) i que no compta per al concurs de Nadal');
  await p.click('#m-dia'); await p.waitForTimeout(100);
  diu(await p.evaluate(() => /RONDA 1 DE 5/.test(document.getElementById('msg').innerText) && !R().ini), 'abans de cada ronda, un quadre per començar-la (el rellotge encara no corre)');
  await p.click('#r-va'); await p.waitForTimeout(100);
  const ls = await p.evaluate(() => R().ls.join(''));
  const millors = await p.evaluate(() => millorsDe(R().ls));
  // una de curta, la més llarga, una d'inventada, una de repetida
  const curta = await p.evaluate(() => { for (const w of DIC) if (w.length === 4 && caben(w, R().ls)) return w; });
  await fes(p, curta); await toca(p, '#b-envia'); await p.waitForTimeout(50);
  let s = await p.evaluate(() => ({ m: R().millor, t: R().trobades.slice(), ara: P.ara.length }));
  diu(s.m === curta && s.ara === 0, `una paraula bona (${curta.toUpperCase()}) es queda com la millor i les fitxes tornen`);
  await fes(p, curta); await toca(p, '#b-envia'); await p.waitForTimeout(50);
  s = await p.evaluate(() => ({ t: R().trobades.length, avis: document.getElementById('avis').textContent }));
  diu(s.t === 1 && /ja la tens/.test(s.avis), 'la mateixa dues vegades no compta: «' + s.avis + '»');
  await toca(p, '#b-esborra'); await toca(p, '#b-esborra'); await toca(p, '#b-esborra'); await toca(p, '#b-esborra');
  // una d'inventada: les lletres en l'ordre de sortida, segur que no és cap paraula
  const inv = await p.evaluate(() => { const r = R(); for (let n = 5; n <= 9; n++) { const w = r.ls.slice(0, n).join(''); if (!DIC.has(w)) return w; } });
  await fes(p, inv); await toca(p, '#b-envia'); await p.waitForTimeout(50);
  s = await p.evaluate(() => ({ m: R().millor, avis: document.getElementById('avis').textContent, ara: P.ara.length }));
  diu(s.m === curta && /no és al diccionari/.test(s.avis) && s.ara > 0, `una d'inventada (${inv.toUpperCase()}) no compta i la paraula es queda per arreglar-la`);
  // treure una lletra tocant-la a la paraula, i barrejar sense perdre-la
  const abans = await p.evaluate(() => P.ara.map(i => R().ls[i]).join(''));
  await toca(p, '#paraula .fitxa[data-k="0"]');
  const despres = await p.evaluate(() => P.ara.map(i => R().ls[i]).join(''));
  await toca(p, '#b-barreja');
  const barrejada = await p.evaluate(() => P.ara.map(i => R().ls[i]).join(''));
  diu(despres === abans.slice(1) && barrejada === despres, `tocant una lletra de la paraula es treu (${abans.toUpperCase()} → ${despres.toUpperCase()}), i BARREJA no la desfà`);
  while (await p.evaluate(() => P.ara.length)) await toca(p, '#b-esborra');
  await toca(p, '#b-envia'); await p.waitForTimeout(30);
  diu(/Toca les lletres/.test(await p.evaluate(() => document.getElementById('avis').textContent)), 'ENVIA sense res diu què has de fer');
  // la més llarga
  await fes(p, millors.w[0]); await toca(p, '#b-envia'); await p.waitForTimeout(60);
  s = await p.evaluate(() => R().millor);
  diu(s === millors.w[0], `la més llarga (${s.toUpperCase()}, ${s.length}) passa a ser la millor`);
  // PROU pregunta abans
  if (millors.n < 9) {
    await toca(p, '#b-prou');
    s = await p.evaluate(() => ({ fi: R().fi, t: document.getElementById('b-prou').textContent }));
    diu(!s.fi && s.t === 'SEGUR?', 'PROU pregunta abans («SEGUR?»): un toc sense voler no acaba la ronda');
    await toca(p, '#b-prou'); await p.waitForTimeout(400);
  } else await p.waitForTimeout(1200);
  s = await p.evaluate(() => ({ fi: R().fi, msg: document.getElementById('msg').innerText }));
  diu(s.fi && /la més llarga que es podia fer/.test(s.msg) && /RONDA 2/.test(s.msg), 'en acabar la ronda, el resum: la teva, la més llarga que es podia fer i RONDA 2');
  await p.click('#r-seg'); await p.waitForTimeout(80); await p.click('#r-va'); await p.waitForTimeout(80);
  // el rellotge: corre de debò, i passat el minut la ronda es tanca sola
  await p.clock.runFor(30000);
  const q = await p.evaluate(() => Math.round(queda()));
  diu(q === 30, `el rellotge corre: al cap de 30 segons en queden ${q}`);
  await p.clock.runFor(31000); await p.waitForTimeout(700);
  s = await p.evaluate(() => ({ fi: R().fi, r: P.r, msg: document.getElementById('msg').innerText }));
  diu(s.fi && /no n'has fet cap/.test(s.msg), 'passat el minut, la ronda es tanca sola (sense paraula, 0 punts)');
  // la P i Escape no paren res, i el botó de pausa no hi és
  await p.click('#r-seg'); await p.click('#r-va');
  await p.keyboard.press('p'); await p.keyboard.press('Escape');
  s = await p.evaluate(() => ({ paused, amagat: !document.getElementById('rec-pausa') || getComputedStyle(document.getElementById('rec-pausa')).display === 'none' }));
  diu(!s.paused && s.amagat, 'no hi ha pausa: el botó s\'amaga i la P no para res');
  // amb el teclat de l'ordinador
  const w3 = await p.evaluate(() => millorsDe(R().ls).w[0]);
  await p.keyboard.type(w3); await p.keyboard.press('Enter'); await p.waitForTimeout(60);
  diu(await p.evaluate(() => R().millor) === w3, `a l'ordinador s'escriu amb el teclat i Retorn l'envia (${w3.toUpperCase()})`);
  // tancar l'app a mig fer: la partida desada, i el rellotge que ha corregut mentrestant
  await p.evaluate(() => desaP());
  const desat = await p.evaluate(() => localStorage.getItem('lletres-2026-12-22'));
  await ctx.close();
  {
    const o = await obre({ dia: '2026-12-22T10:10:00', abans: { 'lletres-2026-12-22': desat } });
    await o.p.waitForTimeout(300);
    await o.p.click('#m-dia'); await o.p.waitForTimeout(500);
    s = await o.p.evaluate(() => ({ r: P.r, fi: P.rondes[2].fi, millor: P.rondes[2].millor, msg: document.getElementById('msg').innerText }));
    diu(s.r === 2 && s.fi && s.millor === w3 && /RONDA 4/.test(s.msg), 'tancant l\'app a mig fer, en tornar continua on era, i la ronda que corria s\'ha acabat mentrestant amb la paraula que tenies');
    // fins al final: dues rondes més
    for (let k = 0; k < 2; k++) {
      await o.p.click('#r-seg'); await o.p.waitForTimeout(60); await o.p.click('#r-va'); await o.p.waitForTimeout(60);
      const w = await o.p.evaluate(() => millorsDe(R().ls).w.find(x => x.length < 9) || millorsDe(R().ls).w[0]);
      await fes(o.p, w.slice(0, 3) === w.slice(0, 3) ? w : w); await toca(o.p, '#b-envia'); await o.p.waitForTimeout(60);
      if (await o.p.evaluate(() => !R().fi)) { await toca(o.p, '#b-prou'); await toca(o.p, '#b-prou'); }
      await o.p.waitForTimeout(900);
    }
    await o.p.waitForTimeout(800);
    // el quadre de les inicials: D'ACORD
    if (await o.p.$('#rec-ok')) { await o.p.click('#rec-ok'); }
    await o.p.waitForTimeout(500);
    s = await o.p.evaluate(() => ({ fi: P.fi, total: total(), msg: document.getElementById('msg').innerText, text: textCompartir(), stats: JSON.parse(localStorage.getItem('lletres-stats')) }));
    const dia = o.enviats.filter(e => /lletres_dia\/2026-12-22/.test(e.url)), sempre = o.enviats.filter(e => /records\/lletres$/.test(e.url));
    diu(s.fi && /punts/.test(s.msg) && dia.length === 1 && dia[0].cos.punts === s.total && sempre.length === 1 && sempre[0].cos.punts === s.stats.punts,
      `al final, el total (${s.total}) va a la taula d'avui una vegada, i els punts de sempre a l'altra (${sempre[0] && sempre[0].cos.punts})`);
    const paraules = (await o.p.evaluate(() => P.rondes.map(r => r.millor))).filter(Boolean);
    diu(/Les Lletres #1 · \d+ punts/.test(s.text) && !paraules.some(w => s.text.toLowerCase().includes(w)), 'el que s\'envia al grup diu els punts i la llargada de cada ronda, mai les paraules: ' + s.text.replace(/\n/g, ' / '));
    // tornant-hi, ja és feta i no es pot tornar a començar
    await o.p.reload(); await o.p.evaluate(() => dicPromesa); await o.p.waitForTimeout(300);
    const m = await o.p.evaluate(() => document.getElementById('msg').innerText);
    await o.p.click('#m-dia'); await o.p.waitForTimeout(400);
    const dia2 = o.enviats.filter(e => /lletres_dia\/2026-12-22/.test(e.url));
    diu(/LA D'AVUI: \d+ PUNTS/.test(m) && dia2.length === 1, 'tornant-hi, el menú diu els punts d\'avui i no es torna a enviar res');
    diu(!o.errors.length, 'sense errors de JavaScript' + (o.errors.length ? ': ' + o.errors[0] : ''));
    await o.ctx.close();
  }
  diu(!errors.length, 'sense errors de JavaScript' + (errors.length ? ': ' + errors[0] : ''));
}

// ===== LA PRÀCTICA =====
{
  const { ctx, p, errors, enviats } = await obre();
  await p.click('#m-prac'); await p.waitForTimeout(80);
  const avui = await p.evaluate(() => JSON.stringify(rondesDe(1)));
  const s = await p.evaluate(() => ({ mode, ls: JSON.stringify(P.rondes.map(r => r.ls)) }));
  for (let k = 0; k < 5; k++) {
    await p.click('#r-va'); await p.waitForTimeout(40);
    await toca(p, '#b-prou'); await toca(p, '#b-prou'); await p.waitForTimeout(500);
    if (k < 4) { await p.click('#r-seg'); await p.waitForTimeout(40); }
  }
  await p.waitForTimeout(900);
  diu(s.mode === 'practica' && s.ls !== avui && await p.evaluate(() => P.fi) && !enviats.some(e => /lletres/.test(e.url)),
    'la pràctica té unes altres lletres i no s\'apunta enlloc');
  diu(!errors.length, 'sense errors de JavaScript' + (errors.length ? ': ' + errors[0] : ''));
  await ctx.close();
}

// ===== LES MIDES =====
for (const [w, h] of [[320, 568], [360, 640], [390, 844]]) {
  const { ctx, p, errors } = await obre({ w, h });
  await p.click('#m-dia'); await p.click('#r-va'); await p.waitForTimeout(100);
  const r = await p.evaluate(() => {
    const dins = el => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5; };
    return { scroll: document.documentElement.scrollWidth > innerWidth + 1,
      fitxes: [...document.querySelectorAll('#fitxes .fitxa, #paraula .fitxa')].every(dins),
      botons: [...document.querySelectorAll('#botons button')].every(dins), mida: document.querySelector('#fitxes .fitxa').getBoundingClientRect().width };
  });
  diu(!r.scroll && r.fitxes && r.botons && r.mida >= 26, `a ${w} px hi cap tot: les nou fitxes (${Math.round(r.mida)} px), la paraula i els botons`);
  diu(!errors.length, 'sense errors de JavaScript' + (errors.length ? ': ' + errors[0] : ''));
  await ctx.close();
}

await b.close();
srv.close();
console.log(malament ? `\n${malament} coses malament` : '\nLes Lletres, bé');
process.exit(malament ? 1 : 0);
