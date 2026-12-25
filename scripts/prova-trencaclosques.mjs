// Comprova El Trencaclosques: que el paisatge del dia surti igual per a
// tothom, que les peces encaixin entre elles (pestanya contra forat), i que
// es jugui amb el dit: treure peces de la safata, que encaixin soles al seu
// lloc, deixar-les per la taula, tornar-les a la safata, les vores primer,
// desar i continuar, acabar-lo (la taula diu el temps, no punts) i fer-ne un
// amb una foto teva, que no compta per a res.
//
//   node scripts/prova-trencaclosques.mjs

import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { writeFileSync, mkdtempSync } from 'fs';
import { tmpdir } from 'os';

const ARREL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const URL_JOC = 'file://' + resolve(ARREL, 'trencaclosques.html');

let malament = 0;
function diu(be, text) { if (!be) malament++; console.log(`${be ? '✓' : '✗'} ${text}`); }

const b = await chromium.launch();
const errors = [], enviats = [];
const obre = async (w = 390, h = 844, neteja = true) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true });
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
  await p.goto(URL_JOC);
  if (neteja) { await p.evaluate(() => { localStorage.clear(); localStorage.setItem('jugador', 'TST'); }); await p.reload(); }
  await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }));
  return { ctx, p };
};
// d'on a on s'arrossega, en punts de la pantalla
const lloc = (p, fn, arg) => p.evaluate(([fn, arg]) => { const r = document.getElementById('c').getBoundingClientRect(); const [x, y] = eval(fn)(arg); return [r.x + x, r.y + y]; }, [fn, arg]);
const arrossega = async (p, [x0, y0], [x1, y1]) => {
  await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 }); await p.mouse.move(x1, y1, { steps: 4 }); await p.mouse.up();
  await p.waitForTimeout(60);
};
// la casella k de la safata (la pagina que es veu) i on s'ha de deixar anar una peça perque encaixi
const SLOT = 'k => { const [x, y, s] = slotRect(k); return [x + s / 2, y + s / 2]; }';
const CASA = 'i => { const q = G.peces[i], [hx, hy] = casa(q); return [hx + L.pw / 2, hy + L.ph / 2 + L.ph * .45]; }';

let { ctx, p } = await obre();

// ---------- 1. el paisatge i les peces ----------
const d = await p.evaluate(() => {
  const suma = n => { const c = paisatge(n), x = c.getContext('2d'), dd = x.getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < dd.length; i += 397) s = (s * 31 + dd[i]) >>> 0; return s; };
  const G0 = novaPartida('dia', COLS_DIA, FILES_DIA, 'TRENCA-1'); let mal = 0;
  const vs = G0.peces.map(q => voresDe(q.c, q.f, G0.V, G0.cols, G0.files));
  G0.peces.forEach((q, i) => {
    const [dalt, dreta, baix, esq] = vs[i];
    if ((q.f === 0) !== (dalt.s === 0) || (q.c === G0.cols - 1) !== (dreta.s === 0) || (q.f === G0.files - 1) !== (baix.s === 0) || (q.c === 0) !== (esq.s === 0)) mal++;
    if (q.c < G0.cols - 1) { const v2 = vs[i + 1][3]; if (v2.s !== -dreta.s || v2.d !== -dreta.d) mal++; }
    if (q.f < G0.files - 1) { const v2 = vs[i + G0.cols][0]; if (v2.s !== -baix.s || v2.d !== -baix.d) mal++; }
  });
  return { igual: suma(5) === suma(5), diferent: suma(5) !== suma(6), n: G0.peces.length, mal };
});
diu(d.igual && d.diferent, 'el paisatge del dia surt igual per a tothom, i l\'endemà és un altre');
// cada dia una escena: els sis primers eren tots el poble, i semblava el mateix
const esc = await p.evaluate(() => {
  const es = []; for (let n = 1; n <= 400; n++) es.push(escenaDe(n));
  let seguides = 0; for (let n = 7; n <= 400; n++) if (es[n - 1] === es[n - 2]) seguides++;
  let tandes = 0; for (let n = 7; n + 5 <= 400; n += 6) if (new Set(es.slice(n - 1, n + 5)).size === ESCENES.length) tandes++;
  let errors = 0; for (let n = 7; n <= 30; n++) try { paisatge(n); } catch (er) { errors++; }
  return { seguides, tandes, totes: Math.floor((400 - 6) / 6), primers: es.slice(0, 6).every(x => x === 'poble'), errors };
});
diu(esc.seguides === 0 && esc.tandes === esc.totes && esc.primers && esc.errors === 0, `a partir del #7, mai la mateixa escena dos dies seguits i, cada sis dies, totes sis (seguides: ${esc.seguides}, errors: ${esc.errors})`);
diu(d.n === 35 && d.mal === 0, `el del dia té ${d.n} peces; les vores de fora són planes i cada pestanya té el seu forat a la del costat`);

// ---------- 2. jugar amb el dit ----------
diu(await p.evaluate(() => /EL D'AVUI/.test(document.getElementById('msg').textContent) && !!document.getElementById('m-foto')), 'en entrar, el menú: el d\'avui o una foto teva');
await p.click('#m-dia');
await p.waitForTimeout(1300);
// (els dies de foto en té 28 o 36, i no 35: es compara amb les que toquen avui)
const nAvui = await p.evaluate(() => pecesDelDia(numero));
diu(await p.evaluate(n => G && G.safata.length === n && G.temps > .8, nAvui), `el d'avui comença amb les ${nAvui} peces a la safata, i el rellotge corre`);
let i0 = await p.evaluate(() => G.safata[0]);
await arrossega(p, await lloc(p, SLOT, 0), await lloc(p, CASA, i0));
diu(await p.evaluate(i => G.peces[i].e === 'l' && !G.safata.includes(i), i0), 'arrossegant una peça de la safata al seu lloc, hi encaixa');
// una altra, a qualsevol lloc de la taula
let i1 = await p.evaluate(() => G.safata[0]);
const lluny = await p.evaluate(i => { const q = G.peces[i], r = document.getElementById('c').getBoundingClientRect(); const x = q.c < 2 ? L.fx + L.fw * .8 : L.fx + L.fw * .1; return [r.x + x + L.pw / 2, r.y + L.fy + (q.f < 3 ? L.fh * .75 : L.fh * .1) + L.ph]; }, i1);
await arrossega(p, await lloc(p, SLOT, 0), lluny);
diu(await p.evaluate(i => G.peces[i].e === 't' && G.z.includes(i), i1), 'deixant-la lluny del seu lloc, es queda per la taula');
// i des de la taula, al seu lloc
const deTaula = await p.evaluate(i => { const q = G.peces[i], [x, y] = posDe(q), r = document.getElementById('c').getBoundingClientRect(); return [r.x + x + L.pw / 2, r.y + y + L.ph / 2]; }, i1);
const aCasa = await p.evaluate(i => { const q = G.peces[i], [hx, hy] = casa(q), r = document.getElementById('c').getBoundingClientRect(); return [r.x + hx + L.pw / 2, r.y + hy + L.ph / 2]; }, i1);
await arrossega(p, deTaula, aCasa);
diu(await p.evaluate(i => G.peces[i].e === 'l' && !G.z.includes(i), i1), 'una de la taula, portada al seu lloc, també hi encaixa');
// treure'n una i tornar-la a la safata
const abans = await p.evaluate(() => G.safata.length);
await arrossega(p, await lloc(p, SLOT, 1), await lloc(p, SLOT, 2));
diu(await p.evaluate(n => G.safata.length === n && !G.peces.some(q => q.e === 't'), abans), 'deixant-la a sobre de la safata, hi torna');
await p.tap('#vores');
const vores = await p.evaluate(() => { const v = i => { const q = G.peces[i]; return q.c === 0 || q.f === 0 || q.c === G.cols - 1 || q.f === G.files - 1; }; const n = G.safata.filter(v).length; return { n, primer: G.safata.slice(0, n).every(v), pag: L.pag }; });
diu(vores.n > 0 && vores.primer && vores.pag === 0, `VORES PRIMER posa les ${vores.n} de vora al davant de la safata`);
await p.tap('#model');
diu(await p.evaluate(() => model === true), 'MODEL ensenya la imatge, clareta, dins del marc');
await p.tap('#model');
// L'usuari va acabar amb 33 de 35 i la safata buida: tocant dues peces
// alhora amb dos dits, la primera es quedava a l'aire i no era enlloc
const enLloc = 'G.peces.every((q, i) => q.e === "l" || (q.e === "s" && G.safata.includes(i)) || (q.e === "t" && G.z.includes(i)))';
const dosDits = await p.evaluate(enLloc => {
  const c = document.getElementById('c'), rc = c.getBoundingClientRect(), n = G.safata.length;
  const ev = (t, id, k) => { const [x, y, s] = slotRect(k); c.dispatchEvent(new PointerEvent(t, { pointerId: id, bubbles: true, clientX: rc.left + x + s / 2, clientY: rc.top + y + s / 2, pointerType: 'touch' })); };
  ev('pointerdown', 1, 0); ev('pointerdown', 2, 1); ev('pointerup', 2, 1); ev('pointerup', 1, 0);
  return { totes: eval(enLloc), n, ara: G.safata.length };
}, enLloc);
diu(dosDits.totes && dosDits.ara === dosDits.n, 'tocant dues peces alhora amb dos dits, no se\'n perd cap');
const aMig = await p.evaluate(() => {
  const c = document.getElementById('c'), rc = c.getBoundingClientRect(), [x, y, s] = slotRect(0);
  c.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 3, bubbles: true, clientX: rc.left + x + s / 2, clientY: rc.top + y + s / 2 }));
  desaPartida(); const q = JSON.parse(localStorage.getItem('trencaclosques-' + G.dia));
  c.dispatchEvent(new PointerEvent('pointerup', { pointerId: 3, bubbles: true, clientX: rc.left + x + s / 2, clientY: rc.top + y + s / 2 }));
  return q.peces.every((r, i) => r.e === 'l' || (r.e === 's' && q.safata.includes(i)) || (r.e === 't' && q.z.includes(i)));
});
diu(aMig, 'si es desa mentre arrossegues una peça, la peça es desa a la safata');

// ---------- 3. desar i continuar ----------
// i una partida desada amb una peça perduda (com la de l'usuari) la recupera
await p.evaluate(() => { const k = 'trencaclosques-' + G.dia; desaPartida(); const q = JSON.parse(localStorage.getItem(k)); q.safata.shift(); localStorage.setItem(k, JSON.stringify(q)); G = null; });
const desat = await p.evaluate(() => { const q = JSON.parse(localStorage.getItem('trencaclosques-' + diaAvui())); return { fetes: q.peces.filter(r => r.e === 'l').length, temps: q.temps, safata: q.safata.length }; });
await p.reload(); await p.waitForTimeout(500);
await p.evaluate(() => document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }));
diu(await p.evaluate(() => /CONTINUA EL D'AVUI/.test(document.getElementById('msg').textContent)), 'tancant i tornant-hi, el menú ofereix CONTINUA EL D\'AVUI');
await p.click('#m-dia');
await p.waitForTimeout(200);
let e = await p.evaluate(() => ({ fetes: G.peces.filter(q => q.e === 'l').length, temps: G.temps }));
diu(e.fetes === desat.fetes && Math.abs(e.temps - desat.temps) < 3, `i continues on eres: ${e.fetes} peces fetes i el rellotge a ${Math.round(e.temps)} s`);
diu(await p.evaluate(enLloc => eval(enLloc), enLloc) && await p.evaluate(n => G.safata.length === n + 1, desat.safata), 'i si se n\'havia perdut alguna, torna a ser a la safata');

// ---------- 4. acabar-lo ----------
enviats.length = 0;
await p.evaluate(() => { const ultima = G.safata[0]; for (const q of G.peces) if (q !== G.peces[ultima]) q.e = 'l'; G.safata = [ultima]; G.z = []; L.pag = 0; G.temps = 192.2; brut = true; });
const iu = await p.evaluate(() => G.safata[0]);
await arrossega(p, await lloc(p, SLOT, 0), await lloc(p, CASA, iu));
await p.waitForTimeout(1200);
for (let k = 0; k < 30 && !await p.$('#rec-ok'); k++) await p.waitForTimeout(100);
if (await p.$('#rec-ok')) await p.click('#rec-ok');
await p.waitForTimeout(600);
e = await p.evaluate(() => ({ fi: G.fi, temps: G.temps, txt: document.getElementById('msg').textContent }));
const dia = await p.evaluate(() => diaAvui());
const env = enviats.find(x => x.url.includes('trencaclosques_dia/' + dia));
diu(e.fi && /FET!/.test(e.txt) && /3:1\d/.test(e.txt), `amb l'última peça s'acaba, i diu el temps (${e.txt.match(/\d+:\d\d/)?.[0]})`);
diu(env && env.punts === 3600 - Math.round(e.temps), `va a la taula d'avui (3.600 − ${Math.round(e.temps)} segons = ${env && env.punts})`);
diu(/TST\s*3:1\d/.test(e.txt) && !/TST\s*34\d\d/.test(e.txt), 'i a la taula hi surt el temps, no els punts');
enviats.length = 0;
await p.reload(); await p.waitForTimeout(800);
await p.evaluate(() => document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }));
diu(await p.evaluate(() => /FET EN 3:1\d/.test(document.getElementById('msg').textContent)), 'tornant-hi, el menú diu que ja l\'has fet i en quant de temps');
await p.click('#m-dia'); await p.waitForTimeout(500);
diu(await p.evaluate(() => G.fi && /FET!/.test(document.getElementById('msg').textContent)) && !enviats.length, 'i tocant-lo ensenya com va anar, sense tornar-lo a apuntar');

// ---------- 5. una foto teva ----------
const carpeta = mkdtempSync(resolve(tmpdir(), 'trenca-'));
const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const x = c.getContext('2d');
  for (let i = 0; i < 40; i++) { x.fillStyle = `hsl(${i * 37},70%,55%)`; x.fillRect((i % 8) * 100, Math.floor(i / 8) * 120, 100, 120); } return c.toDataURL('image/png'); });
const fitxer = resolve(carpeta, 'foto.png'); writeFileSync(fitxer, Buffer.from(png.split(',')[1], 'base64'));
await p.evaluate(() => { hideMsg(); menu(); });
await p.setInputFiles('#fitxer', fitxer);
await p.waitForTimeout(500);
diu(await p.evaluate(() => /QUANTES PECES/.test(document.getElementById('msg').textContent) && document.querySelectorAll('#msg .quantes a').length === 4), 'triant una foto, pregunta quantes peces');
await p.click('#msg .quantes a >> nth=0');
await p.waitForTimeout(300);
e = await p.evaluate(() => ({ mode, n: G.peces.length, ar: IMG.width / IMG.height, cols: G.cols, files: G.files, lider: document.getElementById('lider').textContent }));
diu(e.mode === 'foto' && e.n >= 10 && e.n <= 14 && e.cols > e.files && /no compta/.test(e.lider), `la foto (apaïsada) es talla en ${e.n} peces (${e.cols} × ${e.files}), i diu que no compta`);
await p.reload(); await p.waitForTimeout(500);
await p.evaluate(() => document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }));
diu(await p.evaluate(() => /CONTINUA LA TEVA FOTO/.test(document.getElementById('msg').textContent)), 'tancant a mig fer, la foto es pot continuar');
await p.click('#m-cont'); await p.waitForTimeout(400);
enviats.length = 0;
await p.evaluate(() => { const ultima = G.safata[0]; for (const q of G.peces) if (q !== G.peces[ultima]) q.e = 'l'; G.safata = [ultima]; L.pag = 0; brut = true; });
const iff = await p.evaluate(() => G.safata[0]);
await arrossega(p, await lloc(p, SLOT, 0), await lloc(p, CASA, iff));
await p.waitForTimeout(1300);
diu(await p.evaluate(() => mode === 'foto' && G.fi && /no compten/.test(document.getElementById('msg').textContent)) && !enviats.length, 'acabant la foto, no s\'apunta a cap taula');
await ctx.close();

// ---------- 5b. els dies de foto ----------
// Del #14 (7 de novembre del 2026) al #68 surten les fotos de l'usuari, una
// cada dia: les apaïsades en un trencaclosques de 7 × 4 (les tres primeres) o de
// 7 × 5, i les deu de Taradell (#17 a #26) i les vint del món (#44 a #63),
// quadrades, de 6 × 6. Abans i després, els dibuixats.
{
  const ctx2 = await b.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true });
  await ctx2.route('**/jocs-records*/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' }));
  const p2 = await ctx2.newPage();
  p2.on('pageerror', e => errors.push(String(e)));
  await p2.clock.setFixedTime(new Date('2026-11-07T10:00:00+01:00'));
  await p2.goto(URL_JOC);
  await p2.evaluate(() => { localStorage.clear(); localStorage.setItem('jugador', 'TST'); }); await p2.reload(); await p2.waitForTimeout(500);
  await p2.evaluate(() => document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }));
  const dies = await p2.evaluate(() => ({ abans: fotoDe(13), primer: fotoDe(14)[0], avui: fotoDe(16)[0], tar: [17,26].map(n => fotoDe(n)[0]), parc: fotoDe(43)[0], mon: fotoDe(44)[0], burj: fotoDe(63)[0], tropic: fotoDe(64)[0], darrer: fotoDe(68)[0], despres: fotoDe(69), menu: document.getElementById('msg').textContent }));
  diu(dies.avui === 'pedraforca' && dies.tar.join() === 'taradell-santa-llucia,taradell-torre-don-carles', 'les que ja havien sortit no canvien (el #16 és el Pedraforca) i les de Taradell van del #17 al #26');
  diu(!dies.abans && dies.primer === 'montserrat' && dies.parc === 'park-guell' && dies.mon === 'colosseu' && dies.burj === 'burj-khalifa' && dies.tropic === 'raja-ampat' && dies.darrer === 'bora-bora' && !dies.despres,
    'les cinquanta-cinc fotos surten del #14 al #68 (les del món després del park Güell, i les tropicals després del Burj Khalifa), i abans i després els paisatges dibuixats');
  diu(/Montserrat/.test(dies.menu) && /28 peces/.test(dies.menu) && /feta amb IA/.test(dies.menu), 'el menú del #14 diu Montserrat, 28 peces i que la imatge és feta amb IA');
  await p2.click('#m-dia'); await p2.waitForTimeout(800);
  const f = await p2.evaluate(() => ({ cols: G.cols, files: G.files, w: IMG.width, h: IMG.height, n: G.n, que: document.getElementById('que').textContent,
    marc: L.fx >= 0 && L.fx + L.fw <= L.W && L.fy + L.fh <= L.sy, pw: Math.round(L.pw), ph: Math.round(L.ph) }));
  diu(f.n === 14 && f.cols === 7 && f.files === 4 && f.w === 980 && f.h === 560 && /Montserrat/.test(f.que), `el #14 és la foto de Montserrat, de 7 × 4 peces (${f.w} × ${f.h})`);
  diu(f.marc && f.pw >= 40 && Math.abs(f.pw - f.ph) <= 1, `a 320 px hi cap, amb peces quadrades de ${f.pw} px`);
  await p2.reload(); await p2.waitForTimeout(500);
  await p2.evaluate(() => document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }));
  await p2.click('#m-dia'); await p2.waitForTimeout(800);
  diu(await p2.evaluate(() => G.cols === 7 && G.files === 4 && IMG.width === 980), 'continuant-lo, torna a sortir la foto amb les mateixes peces');
  // el #17 (10 de novembre), la primera de Taradell: quadrada, de 6 × 6
  await p2.clock.setFixedTime(new Date('2026-11-10T10:00:00+01:00'));
  await p2.evaluate(() => localStorage.clear()); await p2.reload(); await p2.waitForTimeout(500);
  await p2.evaluate(() => document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }));
  const menuT = await p2.evaluate(() => document.getElementById('msg').textContent);
  diu(/#17/.test(menuT) && /Santa Llúcia/.test(menuT) && /36 peces/.test(menuT), 'el menú del #17 diu Santa Llúcia (Taradell) i 36 peces');
  await p2.click('#m-dia'); await p2.waitForTimeout(800);
  const t = await p2.evaluate(() => ({ cols: G.cols, files: G.files, w: IMG.width, h: IMG.height, n: G.n,
    marc: L.fx >= 0 && L.fx + L.fw <= L.W && L.fy + L.fh <= L.sy, pw: Math.round(L.pw), ph: Math.round(L.ph) }));
  diu(t.n === 17 && t.cols === 6 && t.files === 6 && t.w === 840 && t.h === 840 && t.marc && Math.abs(t.pw - t.ph) <= 1 && t.pw >= 40,
    `el #17 és de 6 × 6 peces quadrades (${t.w} × ${t.h}, peces de ${t.pw} px) i hi cap a 320 px`);
  // totes les de Taradell es poden baixar i són de 840 × 840
  const mides = await p2.evaluate(() => Promise.all(FOTOS.filter(f => f[0].startsWith('taradell-')).map(f => new Promise(ok => { const im = new Image(); im.onload = () => ok(im.naturalWidth + 'x' + im.naturalHeight); im.onerror = () => ok('falta ' + f[0]); im.src = 'fotos/' + f[0] + '.jpg'; }))));
  diu(mides.length === 10 && mides.every(m => m === '840x840'), 'les deu fotos de Taradell hi són, de 840 × 840 (' + [...new Set(mides)].join(', ') + ')');
  // les vint del món (#44 a #63): quadrades, de 840 × 840 i 6 × 6
  const mon = await p2.evaluate(() => Promise.all(FOTOS.slice(30, 50).map(f => new Promise(ok => { const im = new Image(); im.onload = () => ok(f[2] && f[2].join('x') === '6x6' && im.naturalWidth === 840 && im.naturalHeight === 840 ? 'bé' : f[0]); im.onerror = () => ok('falta ' + f[0]); im.src = 'fotos/' + f[0] + '.jpg'; }))));
  diu(mon.length === 20 && mon.every(x => x === 'bé'), 'les vint fotos del món hi són, de 840 × 840 i 6 × 6 (' + mon.filter(x => x !== 'bé').join(', ') + ')');
  // les apaïsades que encara no havien sortit es van retallar pels costats: 7 × 5 peces
  await p2.clock.setFixedTime(new Date('2026-11-20T10:00:00+01:00'));
  await p2.evaluate(() => localStorage.clear()); await p2.reload(); await p2.waitForTimeout(500);
  await p2.evaluate(() => document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }));
  const menuC = await p2.evaluate(() => document.getElementById('msg').textContent);
  await p2.click('#m-dia'); await p2.waitForTimeout(800);
  const c = await p2.evaluate(() => ({ cols: G.cols, files: G.files, w: IMG.width, h: IMG.height, n: G.n,
    marc: L.fx >= 0 && L.fx + L.fw <= L.W && L.fy + L.fh <= L.sy, pw: Math.round(L.pw), ph: Math.round(L.ph) }));
  diu(/cap de Creus/.test(menuC) && /35 peces/.test(menuC) && c.n === 27 && c.cols === 7 && c.files === 5 && c.w === 784 && c.h === 560 && c.marc && Math.abs(c.pw - c.ph) <= 1 && c.pw >= 40,
    `el #27, el cap de Creus, és de 7 × 5 peces quadrades (${c.w} × ${c.h}, peces de ${c.pw} px) i hi cap a 320 px`);
  const apaisades = await p2.evaluate(() => Promise.all([...FOTOS.slice(13, 30), ...FOTOS.slice(50)].map(f => new Promise(ok => { const im = new Image(); im.onload = () => ok(f[2] && f[2].join('x') === '7x5' && im.naturalWidth === 784 && im.naturalHeight === 560 ? 'bé' : f[0]); im.onerror = () => ok('falta ' + f[0]); im.src = 'fotos/' + f[0] + '.jpg'; }))));
  diu(apaisades.length === 22 && apaisades.every(x => x === 'bé'), 'les altres vint-i-dues apaïsades són de 784 × 560 i de 7 × 5 (' + apaisades.filter(x => x !== 'bé').join(', ') + ')');
  // les cinc tropicals, cada una el seu dia, i l'endemà tornen els paisatges dibuixats
  const tropic = [];
  for (const [dia, n, nom] of [['2026-12-27', 64, 'Raja Ampat (Indonèsia)'], ['2026-12-28', 65, 'una cascada a la selva'], ['2026-12-29', 66, 'Palawan (Filipines)'], ['2026-12-30', 67, 'les Seychelles'], ['2026-12-31', 68, 'Bora Bora (Polinèsia)'], ['2027-01-01', 69, '']]) {
    await p2.clock.setFixedTime(new Date(dia + 'T10:00:00+01:00'));
    await p2.evaluate(() => localStorage.clear()); await p2.reload(); await p2.waitForTimeout(400);
    await p2.evaluate(() => document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }));
    const m = await p2.evaluate(() => document.getElementById('msg').textContent);
    await p2.click('#m-dia'); await p2.waitForTimeout(500);
    const j = await p2.evaluate(() => ({ n: G.n, peces: G.peces.length, w: IMG.width, h: IMG.height, que: document.getElementById('que').textContent, marc: L.fx >= 0 && L.fx + L.fw <= L.W && L.fy + L.fh <= L.sy, pw: Math.round(L.pw) }));
    const foto = !!nom, be = j.n === n && m.includes('#' + n) && j.peces === 35 && j.marc && j.pw >= 40 && /feta amb IA/.test(m) === foto &&
      (foto ? m.includes(nom) && j.que.includes(nom) && j.w === 784 && j.h === 560 : j.h > j.w);
    if (!be) tropic.push('#' + n + ' ' + JSON.stringify(j));
  }
  diu(!tropic.length, 'del 27 al 31 de desembre surten les cinc tropicals, de 35 peces, amb el seu nom, i l\'1 de gener torna un paisatge dibuixat' + tropic.join(' · '));
  await ctx2.close();
}

for (const [w, h] of [[320, 568], [360, 640], [390, 844]]) {
  ({ ctx, p } = await obre(w, h));
  await p.click('#m-dia'); await p.waitForTimeout(300);
  const r = await p.evaluate(() => {
    const dins = el => { const c = el.getBoundingClientRect(); return c.left >= -1 && c.right <= innerWidth + 1 && c.top >= -1 && c.bottom <= innerHeight + 1; };
    return { dins: [document.getElementById('c'), ...document.querySelectorAll('#controls button'), document.querySelector('#wrap > small')].every(dins),
      marc: L.fx >= 0 && L.fx + L.fw <= L.W && L.fy + L.fh <= L.sy, peca: Math.round(L.pw), slot: Math.round(L.slot), porPag: L.porPag };
  });
  diu(r.dins && r.marc && r.slot >= 44 && r.peca >= 40, `a ${w}×${h} hi cap tot: peces de ${r.peca} px al marc, i a la safata ${r.porPag} caselles de ${r.slot} px`);
  await ctx.close();
}

// ---------- el fons fosc o clar ----------
// L'usuari ho va demanar: amb el fons fosc costava de veure les peces.
{
  const { ctx, p } = await obre(320, 568);
  await p.click('#m-dia'); await p.waitForTimeout(300);
  // el color amb què es pinta la taula (la foto del dia embruta el llenç i no es pot llegir)
  const color = () => p.evaluate(() => { const orig = X.fillRect; let c = null;
    X.fillRect = function (...a) { if (c === null) c = X.fillStyle; return orig.apply(this, a); };
    brut = true; dibuixa(); X.fillRect = orig; return [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)); });
  const fosc = await color();
  const b0 = await p.locator('#tema').boundingBox();
  await p.tap('#tema'); await p.waitForTimeout(150);
  const clar = await color();
  const r = await p.evaluate(() => ({ tema, desat: localStorage.getItem('trencaclosques-tema'), text: document.getElementById('tema').textContent }));
  await p.reload(); await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }));
  await p.click('#m-dia'); await p.waitForTimeout(300);
  const tornat = await p.evaluate(() => tema), clar2 = await color();
  await p.tap('#tema'); await p.waitForTimeout(150);
  const fosc2 = await color();
  diu(fosc[0] < 80 && clar[0] > 200 && r.tema === 'clar' && r.desat === 'clar' && r.text.includes('FOSC') && tornat === 'clar' && clar2[0] > 200 && fosc2[0] < 80
    && b0 && b0.x >= 0 && b0.x + b0.width <= 320 && b0.height >= 24,
    `el botó ◐ posa el fons clar (de rgb(${fosc}) a rgb(${clar})), es recorda en tornar-hi, i un altre toc el torna fosc; a 320 px hi cap`);
  await ctx.close();
}

diu(!errors.length, 'cap error de JavaScript' + (errors.length ? ': ' + errors.join(' | ') : ''));
await b.close();
console.log(malament ? `\n${malament} coses malament` : '\nTot bé');
process.exit(malament ? 1 : 0);
