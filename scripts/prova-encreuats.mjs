// Comprova Els Mots Encreuats: que les paraules del banc estiguin ben fetes,
// que les graelles de cada dia siguin uns mots encreuats de debò (cap lletra
// que toqui una altra paraula, tot connectat, que hi capiga), que siguin
// iguals per a tothom i no repeteixin paraules, i que es jugui tocant:
// escriure, canviar de sentit, esborrar, passar de definició, la llista, la
// pista (que pregunta), les lletres equivocades, acabar-los (la taula, pel
// temps), el rellotge que no s'atura, desar i continuar, la pràctica i que hi
// capiga a 320 px.
//
//   node scripts/prova-encreuats.mjs

import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const ARREL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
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
  await p.addInitScript(a => { if (sessionStorage.getItem('__fet')) return; sessionStorage.setItem('__fet', '1');
    localStorage.setItem('jugador', 'TST'); localStorage.setItem('jocs-primer', '0'); if (a) for (const [k, v] of Object.entries(a)) localStorage.setItem(k, v); }, abans || null);
  await p.goto('file://' + resolve(ARREL, 'encreuats.html'));
  await p.waitForTimeout(200);
  return { ctx, p, errors, enviats };
}
const toca = (p, sel) => p.evaluate(s => document.querySelector(s).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })), sel);
const tecla = (p, l) => toca(p, '#teclat button[data-l="' + l + '"]');

// ===== EL BANC I LES GRAELLES =====
{
  const { ctx, p, errors } = await obre();
  const r = await p.evaluate(() => {
    const mal = [], vistes = new Set();
    for (const b of BANC) {
      if (!/^[a-z]{3,9}$/.test(b.w)) mal.push('llarg: ' + b.be);
      if (vistes.has(b.w)) mal.push('repetida: ' + b.be);
      vistes.add(b.w);
      if (new RegExp('\\b' + b.w).test(pla(b.d).replace(/'/g, ' '))) mal.push('a la definició: ' + b.be);
      if (!b.d || b.d.length > 70) mal.push('definició: ' + b.be);
    }
    // les graelles de 400 dies
    const errs = [], mides = {}, quantes = {};
    let repeticions = 0;
    for (let n = 1; n <= 400; n++) {
      const g = graellaDia(n), cel = new Map(), k = (f, c) => f * 100 + c;
      quantes[g.ws.length] = (quantes[g.ws.length] || 0) + 1;
      mides[g.files + '×' + g.cols] = (mides[g.files + '×' + g.cols] || 0) + 1;
      if (g.files > 9 || g.cols > 9) errs.push(n + ': massa gran');
      if (g.ws.length < 7) errs.push(n + ': només ' + g.ws.length + ' paraules');
      for (const w of g.ws) for (let i = 0; i < w.w.length; i++) {
        const f = w.f + (w.h ? i : 0), c = w.c + (w.h ? 0 : i), o = cel.get(k(f, c));
        if (o && o.l !== w.w[i]) errs.push(n + ': lletres que no quadren');
        const x = o || { l: w.w[i], h: null, v: null }; x[w.h ? 'v' : 'h'] = w; cel.set(k(f, c), x);
      }
      // dues caselles del costat han de ser de la mateixa paraula en aquell sentit
      for (const [kk, o] of cel) {
        const f = Math.floor(kk / 100), c = kk % 100;
        const dr = cel.get(k(f, c + 1)), ba = cel.get(k(f + 1, c));
        if (dr && (!o.h || o.h !== dr.h)) errs.push(n + ': dues lletres de costat que no són de la mateixa paraula');
        if (ba && (!o.v || o.v !== ba.v)) errs.push(n + ': dues lletres una sobre l\'altra que no són de la mateixa paraula');
      }
      // tot connectat
      const ini = cel.keys().next().value, vist = new Set([ini]), cua = [ini];
      while (cua.length) { const kk = cua.pop(), f = Math.floor(kk / 100), c = kk % 100;
        for (const v of [k(f + 1, c), k(f - 1, c), k(f, c + 1), k(f, c - 1)]) if (cel.has(v) && !vist.has(v)) { vist.add(v); cua.push(v); } }
      if (vist.size !== cel.size) errs.push(n + ': no tot connectat');
      // els números: cada paraula comença on diu el número, per ordre de lectura
      const nums = [...new Set(g.ws.map(w => w.f * 100 + w.c))].sort((a, b) => a - b);
      if (g.ws.some(w => nums.indexOf(w.f * 100 + w.c) + 1 !== w.n)) errs.push(n + ': números mal posats');
      // dins d'una tanda no es repeteix cap paraula
      const t = Math.floor((n - 1) / DIES_TANDA);
      if ((n - 1) % DIES_TANDA === 0) window.__tanda = new Set();
      for (const w of g.ws) { if (window.__tanda.has(w.w)) repeticions++; window.__tanda.add(w.w); }
    }
    return { mal, banc: BANC.length, errs: errs.slice(0, 5), nerrs: errs.length, mides, quantes, repeticions, dies: DIES_TANDA,
      iguals: JSON.stringify(graellaDia(5)) === JSON.stringify(graellaDia(5)), diferents: JSON.stringify(graellaDia(5)) !== JSON.stringify(graellaDia(6)),
      punts: [puntsDe(0), puntsDe(272.4), puntsDe(9999)] };
  });
  diu(!r.mal.length && r.banc >= 400, `el banc: ${r.banc} paraules de 3 a 9 lletres, cap de repetida ni cap que surti a la seva definició` + (r.mal.length ? ' — ' + r.mal.slice(0, 4).join(', ') : ''));
  diu(!r.nerrs, `400 dies de graelles ben fetes: de ${Object.keys(r.quantes).join(' o ')} paraules (${JSON.stringify(r.quantes)}), cap lletra que en toqui una altra de més, tot connectat, els números al seu lloc i com a molt de 9 × 9` + (r.nerrs ? ' — ' + r.errs.join('; ') : ''));
  diu(r.repeticions === 0, `dins de cada tanda de ${r.dies} dies no es repeteix cap paraula`);
  diu(r.iguals && r.diferents, 'la graella d\'un dia és sempre la mateixa, i cada dia és una altra');
  diu(r.punts[0] === 3600 && r.punts[1] === 3328 && r.punts[2] === 1, `a la taula, 3.600 menys els segons (${r.punts.join(', ')})`);
  diu(!errors.length, 'sense errors de JavaScript' + (errors.length ? ': ' + errors[0] : ''));
  await ctx.close();
}

// ===== JUGAR =====
{
  const { ctx, p, errors, enviats } = await obre();
  const m = await p.evaluate(() => document.getElementById('msg').innerText);
  diu(/MOTS ENCREUATS D'AVUI/.test(m) && /#1/.test(m) && /no compta per al concurs de Nadal/.test(m), 'el menú: els d\'avui (#1) i que no compta per al concurs de Nadal');
  await p.click('#m-dia'); await p.waitForTimeout(100);
  // escriure la primera paraula amb el teclat de la pantalla
  let s = await p.evaluate(() => { const i = paraulaSel(); return { i, w: G.ws[i].w, def: document.getElementById('def').textContent }; });
  diu(s.def.includes(String(s.w.length)), `surt la definició de la paraula triada, amb les lletres que té: «${s.def}»`);
  for (const l of s.w) await tecla(p, l);
  let r = await p.evaluate(i => ({ feta: feta(i), verda: [...document.querySelectorAll('.cel.l.feta')].length, ara: paraulaSel() }), s.i);
  diu(r.feta && r.verda === s.w.length && r.ara !== s.i, `escrivint ${s.w.toUpperCase()}, la paraula es posa verda i passa sola a la següent`);
  // esborrar i tornar enrere
  const w2 = await p.evaluate(() => G.ws[paraulaSel()]);
  const buides = await p.evaluate(i => casellesDe(i).filter(x => !lletraDe(x.f, x.c)).length, await p.evaluate(() => paraulaSel()));
  await tecla(p, 'x'); await tecla(p, 'x');
  await toca(p, '#b-esborra'); await toca(p, '#b-esborra');
  r = await p.evaluate(i => casellesDe(i).filter(x => !lletraDe(x.f, x.c)).length, await p.evaluate(() => paraulaSel()));
  diu(r === buides, '⌫ esborra les lletres i torna enrere');
  // a una casella on es creuen dues paraules, tocant-la dues vegades es canvia de sentit
  const creu = await p.evaluate(() => { for (const o of G.cel.values()) if (o.ws[0] !== undefined && o.ws[1] !== undefined) return o; });
  await toca(p, `.cel[data-f="${creu.f}"][data-c="${creu.c}"]`);
  const h1 = await p.evaluate(() => sel.h);
  await toca(p, `.cel[data-f="${creu.f}"][data-c="${creu.c}"]`);
  const h2 = await p.evaluate(() => sel.h);
  diu(h1 !== h2, 'tocant dues vegades una casella on es creuen dues paraules, es canvia de sentit (→ i ↓)');
  // ◀ ▶
  const a = await p.evaluate(() => paraulaSel()); await toca(p, '#b-seg'); const bb = await p.evaluate(() => paraulaSel());
  await toca(p, '#b-ant'); const c = await p.evaluate(() => paraulaSel());
  diu(a !== bb && c === a, '▶ i ◀ passen a la definició següent i a la d\'abans');
  // la llista de definicions, i tocant-ne una hi vas
  await toca(p, '#b-llista'); await p.waitForTimeout(50);
  const ll = await p.evaluate(() => ({ n: document.querySelectorAll('#msg .llista a').length, feta: document.querySelectorAll('#msg .llista a.feta').length }));
  const nw = await p.evaluate(() => G.ws.length);
  await p.click('#msg .llista a:last-child'); await p.waitForTimeout(50);
  diu(ll.n === nw && ll.feta === 1 && await p.evaluate(() => document.getElementById('msg').style.display === 'none'), `DEFINICIONS les ensenya totes (${ll.n}, la feta ratllada) i tocant-ne una hi vas`);
  // la pista: pregunta abans, +30 s, i la lletra es queda
  const t0 = await p.evaluate(() => P.temps);
  await toca(p, '#b-pista');
  r = await p.evaluate(() => ({ pistes: P.pistes, t: document.getElementById('b-pista').textContent }));
  diu(r.pistes === 0 && /SEGUR/.test(r.t), 'la PISTA pregunta abans («SEGUR? +30 s»)');
  const x = await p.evaluate(() => ({ ...sel }));
  await toca(p, '#b-pista');
  r = await p.evaluate(x => ({ pistes: P.pistes, t: P.temps, l: lletraDe(x.f, x.c), bona: cel(x.f, x.c).l, dita: destapada(x.f, x.c) }), x);
  diu(r.pistes === 1 && r.t - t0 >= 30 && r.l === r.bona && r.dita, 'al segon toc destapa la lletra (en blau, ja no es pot canviar) i suma 30 segons');
  // tot ple però amb una lletra malament: ho diu, i no s'acaba
  await p.evaluate(() => { for (const o of G.cel.values()) P.ll[clauCel(o.f, o.c)] = o.l; const o = [...G.cel.values()].find(o => !destapada(o.f, o.c)); P.ll[clauCel(o.f, o.c)] = o.l === 'z' ? 'y' : 'z'; sel = { f: o.f, c: o.c, h: o.ws[0] !== undefined ? 0 : 1 }; delete P.ll[clauCel(o.f, o.c)]; pinta(); });
  await tecla(p, await p.evaluate(() => { const o = cel(sel.f, sel.c); return o.l === 'z' ? 'y' : 'z'; }));
  r = await p.evaluate(() => ({ fi: P.fi, avis: document.getElementById('avis').textContent }));
  diu(!r.fi && /1 lletra que no hi va/.test(r.avis), 'tot ple però amb una lletra equivocada: no s\'acaba i diu «' + r.avis + '»');
  // el rellotge: corre, i també amb el menú obert
  const t1 = await p.evaluate(() => P.temps);
  await toca(p, '#b-menu'); await p.clock.runFor(10000); await p.waitForTimeout(100);
  const t2 = await p.evaluate(() => P.temps);
  diu(t2 - t1 >= 9, `el rellotge no s'atura, ni amb el menú obert (+${Math.round(t2 - t1)} s)`);
  await p.keyboard.press('p'); await p.keyboard.press('Escape');
  r = await p.evaluate(() => ({ paused, amagat: !document.getElementById('rec-pausa') || getComputedStyle(document.getElementById('rec-pausa')).display === 'none' }));
  diu(!r.paused && r.amagat, 'no hi ha pausa: el botó s\'amaga i la P no para res');
  // tancar l'app: en tornar, continua on era i s'hi suma el temps que ha estat tancada
  await p.evaluate(() => desaP());
  const desat = await p.evaluate(() => localStorage.getItem('encreuats-2026-12-22'));
  const temps = await p.evaluate(() => P.temps);
  await ctx.close();
  const o = await obre({ dia: '2026-12-22T10:05:00', abans: { 'encreuats-2026-12-22': desat } });
  await o.p.click('#m-dia'); await o.p.waitForTimeout(100);
  r = await o.p.evaluate(() => ({ t: P.temps, pistes: P.pistes, plenes: Object.keys(P.ll).length }));
  diu(r.pistes === 1 && r.t - temps >= 270, `tancant l'app a mig fer, en tornar continua on era i el rellotge ha seguit corrent (+${Math.round(r.t - temps)} s)`);
  // arreglar la lletra: s'acaba
  await o.p.evaluate(() => { const x = [...G.cel.values()].find(x => lletraDe(x.f, x.c) !== x.l); sel = { f: x.f, c: x.c, h: x.ws[0] !== undefined ? 0 : 1 }; });
  await tecla(o.p, await o.p.evaluate(() => cel(sel.f, sel.c).l));
  await o.p.waitForTimeout(1700);
  // el quadre de les inicials: D'ACORD
  if (await o.p.$('#rec-ok')) await o.p.click('#rec-ok');
  await o.p.waitForTimeout(400);
  r = await o.p.evaluate(() => ({ fi: P.fi, t: P.temps, msg: document.getElementById('msg').innerText, text: textCompartir() }));
  const dia = o.enviats.filter(e => /encreuats_dia\/2026-12-22/.test(e.url));
  diu(r.fi && /FETS!/.test(r.msg) && dia.length === 1 && Math.abs(dia[0].cos.punts - (3600 - Math.round(r.t))) <= 1,
    `acabats: el temps va a la taula d'avui una vegada (${dia[0] && dia[0].cos.punts} = 3.600 menys els segons)`);
  const paraules = await o.p.evaluate(() => G.ws.map(w => w.w));
  diu(/Els Mots Encreuats #1 · \d+:\d\d/.test(r.text) && /💡/.test(r.text) && !paraules.some(w => r.text.toLowerCase().includes(w)),
    'el que s\'envia al grup diu el temps i les pistes, mai les paraules: ' + r.text.replace(/\n/g, ' / '));
  diu(/AVELLANA|→|↓/.test(r.msg), 'al final s\'ensenyen totes les paraules ben escrites amb la seva definició');
  await o.p.reload(); await o.p.waitForTimeout(300);
  const m2 = await o.p.evaluate(() => document.getElementById('msg').innerText);
  await o.p.click('#m-dia'); await o.p.waitForTimeout(300);
  diu(/ELS D'AVUI: \d+:\d\d/.test(m2) && o.enviats.filter(e => /encreuats_dia/.test(e.url)).length === 1, 'tornant-hi, el menú diu el temps d\'avui i no es torna a enviar res');
  diu(!errors.length && !o.errors.length, 'sense errors de JavaScript' + (errors.length || o.errors.length ? ': ' + (errors[0] || o.errors[0]) : ''));
  await o.ctx.close();
}

// ===== LA PRÀCTICA =====
{
  const { ctx, p, errors, enviats } = await obre();
  await p.click('#m-prac'); await p.waitForTimeout(80);
  const r = await p.evaluate(() => { const avui = new Set(graellaDia(1).ws.map(w => w.w)); return { mode, cap: !G.ws.some(w => avui.has(w.w)), n: G.ws.length }; });
  await p.evaluate(() => { for (const o of G.cel.values()) P.ll[clauCel(o.f, o.c)] = o.l; comprova(); });
  await p.waitForTimeout(1600);
  diu(r.mode === 'practica' && r.cap && r.n >= 6 && await p.evaluate(() => P.fi) && !enviats.some(e => /encreuats/.test(e.url)),
    `la pràctica té unes altres paraules (${r.n}), cap de les d'avui, i no s'apunta enlloc`);
  diu(!errors.length, 'sense errors de JavaScript' + (errors.length ? ': ' + errors[0] : ''));
  await ctx.close();
}

// ===== LES MIDES =====
for (const [w, h] of [[320, 568], [360, 640], [390, 844]]) {
  const { ctx, p, errors } = await obre({ w, h });
  await p.click('#m-dia'); await p.waitForTimeout(100);
  // el dia amb la graella més gran dels 40 primers
  const n = await p.evaluate(() => { let m = 1, a = 0; for (let n = 1; n <= 40; n++) { const g = graellaDia(n); if (g.files * g.cols > a) { a = g.files * g.cols; m = n; } } return m; });
  await p.evaluate(n => { P = novaP('dia', graellaDia(n)); P.comencada = true; carregaG(); triaPrimera(); construeix(); }, n);
  const r = await p.evaluate(() => {
    const dins = el => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 && r.top >= 0; };
    return { scroll: document.documentElement.scrollWidth > innerWidth + 1, graella: dins(document.getElementById('graella')),
      tecles: [...document.querySelectorAll('#teclat button, #pista button')].every(dins), c: document.querySelector('.cel').getBoundingClientRect().width,
      def: dins(document.getElementById('def')), mida: G.files + '×' + G.cols };
  });
  diu(!r.scroll && r.graella && r.tecles && r.def && r.c >= 24, `a ${w} px hi cap tot amb la graella més gran (${r.mida}, caselles de ${Math.round(r.c)} px), la definició i el teclat`);
  diu(!errors.length, 'sense errors de JavaScript' + (errors.length ? ': ' + errors[0] : ''));
  await ctx.close();
}

await b.close();
console.log(malament ? `\n${malament} coses malament` : '\nEls Mots Encreuats, bé');
process.exit(malament ? 1 : 0);
