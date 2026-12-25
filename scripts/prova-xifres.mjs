// Comprova el Xifres: que cap ronda no surti sense solucio, que l'objectiu
// sigui sempre de 101 a 999 i no quedi a tocar d'una fitxa de sortida, que
// les operacions prohibides es rebutgin, i que es pugui jugar una partida
// sencera tocant la pantalla fins al quadre del final.
//
//   node scripts/prova-xifres.mjs
//
// La dificultat es mesura amb el cercador complet (de quantes fitxes com a
// minim es pot fer l'objectiu), no amb la primera solucio que surti: la
// primera que troba el cercador rapid en gasta gairebe sempre cinc i no diu
// res de com de dificil es la ronda.

import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const ARREL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PER_RONDA = 40;

// Tots els valors que es poden fer, i amb quantes fitxes com a minim.
function minimFitxes(nums, objectiu) {
  const millor = new Map();
  const vist = new Set();
  function rec(llista) {
    const clau = llista.map(o => o.v + '/' + o.k).sort().join(',');
    if (vist.has(clau)) return;
    vist.add(clau);
    for (const o of llista) {
      const p = millor.get(o.v);
      if (p === undefined || o.k < p) millor.set(o.v, o.k);
    }
    if (llista.length < 2) return;
    for (let i = 0; i < llista.length; i++)
      for (let j = i + 1; j < llista.length; j++) {
        const a = llista[i], b = llista[j], k = a.k + b.k;
        const resta = [];
        for (let t = 0; t < llista.length; t++) if (t !== i && t !== j) resta.push(llista[t]);
        const gran = Math.max(a.v, b.v), petit = Math.min(a.v, b.v);
        const cands = [a.v + b.v];
        if (a.v !== b.v) cands.push(gran - petit);
        if (a.v !== 1 && b.v !== 1) cands.push(a.v * b.v);
        if (petit > 1 && gran % petit === 0) cands.push(gran / petit);
        for (const v of cands) if (v > 0 && v <= 100000) rec([...resta, { v, k }]);
      }
  }
  rec(nums.map(v => ({ v, k: 1 })));
  return millor.get(objectiu);
}

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
await ctx.route('**/jocs-records*/**', r => r.fulfill({
  status: 200, contentType: 'application/json',
  headers: { 'access-control-allow-origin': '*' }, body: '[]',
}));
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', e => errors.push(String(e)));
await p.goto('file://' + resolve(ARREL, 'xifres.html'));
await p.waitForTimeout(700);

let malament = 0;

// ---- les rondes ----
const rondes = await p.evaluate(N => {
  const out = [];
  for (let r = 1; r <= RONDES; r++)
    for (let k = 0; k < N; k++) {
      ronda = r;
      const t0 = performance.now();
      novaRonda();
      out.push({
        r, nums: fitxes.map(f => f.v), obj: objectiu,
        ms: performance.now() - t0,
        // el joc diu que en sap una: que sigui de debo
        seva: !!busca(fitxes.map(f => f.v), objectiu),
      });
    }
  return out;
}, PER_RONDA);

const perR = {};
let fora = 0, aProp = 0, senseSolucio = 0, pitjorMs = 0;
for (const x of rondes) {
  if (x.obj < 101 || x.obj > 999) fora++;
  if (x.nums.some(n => Math.abs(n - x.obj) <= 15)) aProp++;
  if (!x.seva) senseSolucio++;
  pitjorMs = Math.max(pitjorMs, x.ms);
  const m = minimFitxes(x.nums, x.obj);
  if (m === undefined) senseSolucio++;
  (perR[x.r] ||= {})[m] = ((perR[x.r] || {})[m] || 0) + 1;
}
const total = rondes.length;
const diu = (be, txt) => { if (!be) malament++; console.log(`${be ? '✓' : '✗'} ${txt}`); };
diu(senseSolucio === 0, `${total} rondes generades, totes amb solució exacta`);
diu(fora === 0, `l'objectiu sempre és de 101 a 999 (${fora} fora)`);
diu(aProp === 0, `cap objectiu no queda a tocar d'una fitxa de sortida (${aProp})`);
diu(pitjorMs < 400, `fer una ronda costa com a molt ${pitjorMs.toFixed(0)} ms`);

// La rampa: les primeres rondes s'han de poder veure a ull i les ultimes no.
const mitjana = r => {
  const d = perR[r]; let s = 0, n = 0;
  for (const [k, v] of Object.entries(d)) { s += Number(k) * v; n += v; }
  return s / n;
};
const primera = mitjana(1), ultima = mitjana(10);
diu(primera <= 3.3, `ronda 1: calen ${primera.toFixed(1)} fitxes de mitjana (curta, es veu a ull)`);
diu(ultima >= 4.5, `ronda 10: calen ${ultima.toFixed(1)} fitxes de mitjana (llarga, s'hi ha de pensar)`);
diu(ultima - primera >= 1.2, `la rampa puja de ${primera.toFixed(1)} a ${ultima.toFixed(1)} fitxes`);

// ---- les regles de les operacions ----
const regles = await p.evaluate(() => {
  const out = [];
  const prova = (a, o, bb, que, haDePassar) => {
    ronda = 1; novaRonda();
    fitxes = [{ id: 901, v: a, gran: false }, { id: 902, v: bb, gran: false }];
    inicials = fitxes.map(f => ({ ...f }));
    objectiu = 500; state = 'juga'; historial = []; pila = [];
    selA = 901; opSel = o;
    const abans = fitxes.length;
    opera(902);
    out.push({ que, be: (fitxes.length !== abans) === haDePassar });
  };
  prova(3, '-', 8, 'no deixa fer 3 − 8, que dona negatiu', false);
  prova(5, '-', 5, 'no deixa fer 5 − 5, que dona zero', false);
  prova(7, '/', 2, 'no deixa fer 7 ÷ 2, que dona decimal', false);
  prova(10, '/', 5, 'deixa fer 10 ÷ 5', true);
  prova(6, '*', 7, 'deixa fer 6 × 7', true);
  return out;
});
for (const r of regles) diu(r.be, r.que);

// ---- una partida sencera, tocant la pantalla ----
const box = await p.locator('#game').boundingBox();
const ALT = await p.evaluate(() => H);
await p.evaluate(() => { start(); });
await p.waitForTimeout(150);
const toca = async (cx, cy) => {
  await p.mouse.click(box.x + cx / 400 * box.width, box.y + cy / ALT * box.height);
  await p.waitForTimeout(30);
};
let exactes = 0;
for (let r = 0; r < 10; r++) {
  const sol = await p.evaluate(() => solucio);
  for (const [pp, op, qq] of sol) {
    const on = await p.evaluate(([pp, op, qq]) => {
      const iA = fitxes.findIndex(f => f.v === pp);
      const iB = fitxes.findIndex((f, k) => f.v === qq && k !== iA);
      if (iA < 0 || iB < 0) return null;
      const bA = caixaFitxa(iA), bB = caixaFitxa(iB), bO = caixaOp(OPS.findIndex(o => o[0] === op));
      return [[bA.x + bA.w / 2, bA.y + bA.h / 2], [bO.x + bO.w / 2, bO.y + bO.h / 2],
              [bB.x + bB.w / 2, bB.y + bB.h / 2]];
    }, [pp, op, qq]);
    if (!on) break;
    for (const [cx, cy] of on) await toca(cx, cy);
  }
  if (await p.evaluate(() => millorDist) === 0) exactes++;
  await p.evaluate(() => { esperaSeg = 0; });
  await toca(200, 300);
  await p.waitForTimeout(90);
}
await p.waitForTimeout(600);
const fi = await p.evaluate(() => ({ state, score }));
diu(exactes === 10, `les 10 rondes es poden encertar tocant la pantalla (${exactes}/10)`);
diu(fi.state === 'over', `la partida s'acaba sola a la ronda 10 (${fi.score} punts)`);
diu(errors.length === 0, errors.length ? 'error de JavaScript: ' + errors[0] : 'cap error de JavaScript');

// ---- EL XIFRES D'AVUI: cinc rondes iguals per a tothom, amb el rellotge de debò ----
{
  const obre = async (dia, abans) => {
    const cx = await b.newContext({ viewport: { width: 390, height: 844 } });
    const enviats = [];
    await cx.route('**/jocs-records*/**', r => { const q = r.request();
      if (q.method() === 'POST') enviats.push({ url: q.url(), cos: JSON.parse(q.postData() || '{}') });
      r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: q.method() === 'POST' ? '{"ok":true,"posicio":1}' : '[]' }); });
    const pg = await cx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
    await pg.clock.install({ time: new Date(dia) });
    await pg.addInitScript(a => { if (sessionStorage.getItem('__fet')) return; sessionStorage.setItem('__fet', '1');
      localStorage.setItem('jugador', 'TST'); localStorage.setItem('jocs-primer', '0'); if (a) for (const [k, v] of Object.entries(a)) localStorage.setItem(k, v); }, abans || null);
    await pg.goto('file://' + resolve(ARREL, 'xifres.html')); await pg.waitForTimeout(400);
    const bx = await pg.locator('#game').boundingBox();
    const tc = async (x0, y0) => { await pg.mouse.click(bx.x + x0 / 400 * bx.width, bx.y + y0 / ALT * bx.height); await pg.waitForTimeout(30); };
    // fa la ronda tocant la solució
    const resol = async () => {
      for (const [pp, op, qq] of await pg.evaluate(() => solucio)) {
        const on = await pg.evaluate(([pp, op, qq]) => { const iA = fitxes.findIndex(f => f.v === pp), iB = fitxes.findIndex((f, k) => f.v === qq && k !== iA);
          if (iA < 0 || iB < 0) return null; const bA = caixaFitxa(iA), bB = caixaFitxa(iB), bO = caixaOp(OPS.findIndex(o => o[0] === op));
          return [[bA.x + bA.w / 2, bA.y + bA.h / 2], [bO.x + bO.w / 2, bO.y + bO.h / 2], [bB.x + bB.w / 2, bB.y + bB.h / 2]]; }, [pp, op, qq]);
        if (!on) break; for (const [x0, y0] of on) await tc(x0, y0);
      }
    };
    return { cx, pg, errs, enviats, tc, resol };
  };
  let o = await obre('2026-12-28T10:00:00');
  const m = await o.pg.evaluate(() => document.getElementById('msg').innerText);
  diu(/EL XIFRES D'AVUI/.test(m) && /PARTIDA LLIURE/.test(m) && /entra a la lliga/i.test(m) && await o.pg.evaluate(() => state === 'menu'),
    'en entrar surt el menú: EL XIFRES D\'AVUI o la PARTIDA LLIURE, i que entra a la lliga');
  await o.pg.click('#m-dia'); await o.pg.waitForTimeout(80);
  diu(/RONDA 1 DE 5/.test(await o.pg.evaluate(() => document.getElementById('msg').innerText)) && await o.pg.evaluate(() => state === 'menu'),
    'abans de cada ronda, un quadre per començar-la (el rellotge encara no corre)');
  await o.pg.click('#r-va'); await o.pg.waitForTimeout(80);
  const r1 = await o.pg.evaluate(() => ({ f: fitxes.map(f => f.v).join(), obj: objectiu }));
  // la mateixa ronda en un altre mòbil, i la d'un altre dia
  const o2 = await obre('2026-12-28T18:00:00'); await o2.pg.click('#m-dia'); await o2.pg.click('#r-va'); await o2.pg.waitForTimeout(60);
  const r1b = await o2.pg.evaluate(() => ({ f: fitxes.map(f => f.v).join(), obj: objectiu }));
  await o2.cx.close();
  const o3 = await obre('2026-12-29T10:00:00'); await o3.pg.click('#m-dia'); await o3.pg.click('#r-va'); await o3.pg.waitForTimeout(60);
  const r1c = await o3.pg.evaluate(() => ({ f: fitxes.map(f => f.v).join(), obj: objectiu }));
  await o3.cx.close();
  diu(r1.f === r1b.f && r1.obj === r1b.obj && (r1.f !== r1c.f || r1.obj !== r1c.obj), `la ronda d'avui és la mateixa per a tothom (${r1.obj} amb ${r1.f}), i demà és una altra`);
  // la P no para res, i el rellotge corre
  await o.pg.keyboard.press('p'); await o.pg.clock.runFor(20000); await o.pg.waitForTimeout(100);
  const t = await o.pg.evaluate(() => ({ paused, temps: Math.round(temps) }));
  diu(!t.paused && t.temps >= 66 && t.temps <= 70, `no hi ha pausa i el rellotge corre per l'hora de debò (al cap de 20 s en queden ${t.temps})`);
  // encertar la primera
  await o.resol(); await o.pg.waitForTimeout(100);
  let d = await o.pg.evaluate(() => ({ ...D }));
  diu(d.punts[0] >= 100 && d.dist[0] === 0 && d.ini === 0, `encertant-la, la ronda 1 val ${d.punts[0]} punts (100 i els segons que sobren)`);
  // la segona comença tocant; tancant l'app a mig fer, el rellotge segueix i la ronda es tanca sola
  await o.pg.evaluate(() => { esperaSeg = 0; }); await o.tc(200, 300); await o.pg.waitForTimeout(80);
  d = await o.pg.evaluate(() => ({ r: D.r, ini: D.ini > 0 }));
  diu(d.r === 2 && d.ini, 'tocant després del resum comença la ronda 2');
  const desat = await o.pg.evaluate(() => localStorage.getItem('xifres-2026-12-28'));
  await o.cx.close();
  o = await obre('2026-12-28T10:10:00', { 'xifres-2026-12-28': desat });
  await o.pg.click('#m-dia'); await o.pg.waitForTimeout(200);
  d = await o.pg.evaluate(() => ({ r: D.r, punts: D.punts.slice(), state }));
  diu(d.r === 2 && d.punts.length === 2 && d.state === 'fiRonda', `tancant l'app a mig fer, en tornar la ronda que corria ja s'ha acabat (${d.punts[1]} punts)`);
  // fins al final
  for (let k = 0; k < 3; k++) {
    await o.pg.evaluate(() => { esperaSeg = 0; }); await o.tc(200, 300); await o.pg.waitForTimeout(60);
    await o.resol(); await o.pg.waitForTimeout(80);
  }
  await o.pg.evaluate(() => { esperaSeg = 0; }); await o.tc(200, 300); await o.pg.waitForTimeout(700);
  if (await o.pg.$('#rec-ok')) await o.pg.click('#rec-ok');
  // que el servidor hagi respost abans de tornar a carregar la pàgina
  await o.pg.waitForFunction(() => D.nou === false, null, { timeout: 5000 }).catch(() => {});
  d = await o.pg.evaluate(() => ({ fi: D.fi, total: totalDia(), state, msg: document.getElementById('msg').innerText, text: textCompartir() }));
  const env = o.enviats.filter(e => /xifres_dia\/2026-12-28/.test(e.url));
  diu(d.fi && d.state === 'over' && env.length === 1 && env[0].cos.punts === d.total && /EL XIFRES D'AVUI/.test(d.msg),
    `en acabar les cinc, el total (${d.total}) va a la taula d'avui una sola vegada`);
  diu(/El Xifres #7 · \d+ punts/.test(d.text) && /🎯/.test(d.text), 'el que s\'envia al grup: els punts i una 🎯 per ronda encertada: ' + d.text.replace(/\n/g, ' / '));
  await o.pg.reload(); await o.pg.waitForTimeout(300);
  const m2 = await o.pg.evaluate(() => document.getElementById('msg').innerText);
  await o.pg.click('#m-dia'); await o.pg.waitForTimeout(300);
  diu(/EL D'AVUI: \d+ PUNTS/.test(m2) && o.enviats.filter(e => /xifres_dia/.test(e.url)).length === 1, 'tornant-hi, el menú diu els punts d\'avui i no es torna a enviar res');
  // la partida lliure segueix com sempre, amb pausa
  await o.pg.evaluate(() => start()); await o.pg.keyboard.press('p');
  diu(await o.pg.evaluate(() => mode === 'lliure' && paused && !document.body.classList.contains('dia')), 'la partida lliure segueix com sempre, i té pausa');
  diu(!o.errs.length, o.errs.length ? 'error de JavaScript: ' + o.errs[0] : 'cap error de JavaScript');
  await o.cx.close();
}

console.log(malament ? `\n${malament} coses malament` : '\nel Xifres, bé');
await b.close();
process.exit(malament ? 1 : 0);
