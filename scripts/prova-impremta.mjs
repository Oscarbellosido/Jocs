// Comprova La Impremta: que el diccionari porti plurals i verbs conjugats,
// que es puguin fer paraules tocant la pantalla, que les que no existeixen no
// costin res, que descartar canviï lletres, que el censor prohibeixi de debo,
// que la mateixa llavor doni la mateixa partida (el repte i la del dia en
// depenen), que la partida del dia s'apunti a la taula del dia una sola
// vegada, que el repte es pugui obrir des de l'enllac, i que un jugador
// automatic arribi a uns quants capitols i la partida s'acabi. I que el joc
// s'expliqui pas a pas el primer cop (i nomes el primer), amb els numeros de
// debo i sense haver de baixar cap pagina a 320 px.
//
//   node scripts/prova-impremta.mjs
//
// Com al Garbuix, el diccionari es llegeix amb fetch() i des de file:// el
// navegador no ho deixa fer: la prova serveix el repositori per http.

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
  if (!cami.startsWith(ARREL) || !fs.existsSync(cami) || fs.statSync(cami).isDirectory()) {
    res.writeHead(404); res.end(); return;
  }
  res.writeHead(200, { 'content-type': TIPUS[extname(cami)] || 'application/octet-stream' });
  fs.createReadStream(cami).pipe(res);
});
await new Promise(r => servidor.listen(0, '127.0.0.1', r));
const URL_JOC = `http://127.0.0.1:${servidor.address().port}/impremta.html`;

let malament = 0;
function diu(be, text) { if (!be) malament++; console.log(`${be ? '✓' : '✗'} ${text}`); }

const b = await chromium.launch();
const enviats = [];
// nou: algu que no hi ha jugat mai, i li surt l'explicacio
async function obre(hash = '', { w = 390, h = 844, nou = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true });
  if (!nou) await ctx.addInitScript(() => localStorage.setItem('impremta-ajuda', '{"i":1,"b":1,"c":1}'));
  await ctx.route('**/jocs-records*/**', r => {
    if (r.request().method() === 'POST') enviats.push(r.request().url());
    const cos = r.request().method() === 'POST'
      ? JSON.stringify({ top: [{ n: 'TST', p: 5, t: 1 }], posicio: 1 }) : '[]';
    return r.fulfill({ status: 200, contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' }, body: cos });
  });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', e => p.errors.push(String(e)));
  await p.goto(URL_JOC + hash);
  await p.waitForFunction(() => DIC !== null || errorDic, null, { timeout: 30000 });
  await p.waitForTimeout(300);
  return p;
}
const errorsDe = [];

// --- COM ES JUGA, pas a pas --- (en una pagina a part, mentre es fa la resta)
async function provaAjuda() {
  const q = await obre('', { w: 320, h: 568, nou: true });
  errorsDe.push(q);
  const caixa = await q.locator('#game').boundingBox();
  const toca = async (x, y) => { await q.touchscreen.tap(caixa.x + x / 420 * caixa.width, caixa.y + y / 580 * caixa.height); await q.waitForTimeout(80); };
  const pag = () => q.evaluate(() => { const m = document.getElementById('msg'), r = m.getBoundingClientRect(), g = m.querySelector('.pag');
    return m.style.display !== 'block' || !g ? null : { tit: m.firstChild.textContent, t: g.textContent.replace(/\s+/g, ' '),
      cap: m.scrollHeight <= m.clientHeight + 1 && g.scrollWidth <= g.clientWidth + 1 && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }; });
  const seg = async () => { await q.locator('#a-seg, #a-tanca').tap(); await q.waitForTimeout(80); };
  diu(await pag() === null, 'al menú no surt cap explicació sola');
  await toca(210, 311);                                  // PARTIDA DEL DIA
  const p1 = await pag();
  diu(p1 && p1.tit === 'QUÈ HAS DE FER' && /8 lletres/.test(p1.t) && /la primera, 100/.test(p1.t), 'en començar la primera partida, el joc s\'explica: què has de fer');
  // el que hi ha a sota no es pot tocar
  await toca(60, 470); await q.locator('#b1').dispatchEvent('pointerdown'); await q.keyboard.press('Enter');
  diu(await q.evaluate(() => P.comp.length === 0 && P.descarts === 3 && P.impressions === 4 && state === 'pagina'), 'mentre s\'explica, no es pot tocar res de la partida sense voler');
  await seg(); const p2 = await pag();
  // els numeros de l'explicacio son els que fa el joc de debo
  const n = await q.evaluate(() => { const v = (p, s = []) => { const g = P.segells; P.segells = s; const r = calcula([...p].map(l => ({ l })), [...p], p).total; P.segells = g; return r; };
    const ma = [...'stacneal'], queda = ma.slice(); const cap = [...'caseta'].every(l => { const k = queda.indexOf(l); if (k < 0) return false; queda.splice(k, 1); return true; });
    return { casa: v('casa'), caseta: v('caseta'), tinta: v('casa', [{ id: 'tinta', n: 0 }]), hiSon: ['casa', 'caseta', 'cases', 'menjo'].every(w => DIC.has(w)), cap: cap || queda, }; });
  diu(p2 && p2.tit === 'ELS PUNTS' && p2.t.includes('= ' + n.casa) && p2.t.includes('= ' + n.caseta) && n.hiSon,
    `com es compten els punts, amb els números de debò (CASA ${n.casa}, CASETA ${n.caseta})`);
  await seg(); const p3 = await pag();
  diu(p3 && /DESCARTA/.test(p3.t) && /acaba la partida i apunta els punts/.test(p3.t) && /Si no l'acabes, compten els punts que portes/.test(p3.t), 'i què fer si no surt cap paraula, com acabar-la i què passa si no s\'acaba avui');
  await seg();
  diu(await pag() === null && await q.evaluate(() => !ajudaOberta && P.mode === 'dia' && P.impressions === 4), 'A JUGAR! la tanca, i la partida és al començament');
  await toca(60, 470);
  diu(await q.evaluate(() => P.comp.length === 1), 'i ja es pot jugar');
  await q.evaluate(() => { P.impres = P.objectiu; cobra(); aLaBotiga(); }); await q.waitForTimeout(60);
  const p4 = await pag();
  diu(p4 && p4.tit === 'LA BOTIGA' && /segells/.test(p4.t) && p4.t.includes('= ' + n.tinta), `la botiga s'explica la primera vegada que hi arribes (CASA amb un segell, ${n.tinta})`);
  await seg();
  await q.evaluate(() => { seguentPagina(); P.impres = P.objectiu; cobra(); aLaBotiga(); }); await q.waitForTimeout(60);
  const p4b = await pag();
  await q.evaluate(() => seguentPagina()); await q.waitForTimeout(60);
  const p5 = await pag(), cs = await q.evaluate(() => CENSORS[P.censor].nom);
  diu(p4b === null && p5 && p5.tit === 'EL CENSOR' && p5.t.includes(cs), `la segona vegada ja no, i el censor, quan te'l trobes, amb la prohibició que toca (${cs})`);
  await seg();
  await q.evaluate(() => { P.impres = P.objectiu; cobra(); aLaBotiga(); seguentPagina(); novaPartida('lliure', 'ALTRA'); }); await q.waitForTimeout(60);
  diu(await pag() === null, 'començant-ne una altra, no torna a sortir res');
  // el «?» de dalt: totes les pagines, seguides
  await toca(225, 24);
  const totes = []; for (let i = 0; i < 5; i++) { totes.push(await pag()); await seg(); }
  diu(totes.every(Boolean) && totes.map(x => x.tit).join() === 'QUÈ HAS DE FER,ELS PUNTS,SI NO ET SURT CAP PARAULA,LA BOTIGA,EL CENSOR' && await pag() === null,
    'el «?» de dalt les torna a ensenyar totes cinc');
  const caben = [p1, p2, p3, p4, p5, ...totes];
  diu(caben.every(x => x && x.cap), 'a 320×568 cada pàgina hi cap sencera' + (caben.every(x => x && x.cap) ? '' : ': ' + caben.filter(x => !x || !x.cap).map(x => x && x.tit).join()));
  // des del menu, i qui ja en sap
  await q.evaluate(() => { localStorage.removeItem('impremta-ajuda'); localStorage.removeItem('impremta-dia'); P = null; state = 'inici'; esborraPartida(); }); await q.waitForTimeout(80);
  await toca(210, 217);
  const m = await pag(); await q.locator('#a-salta').tap(); await q.waitForTimeout(80);
  await toca(210, 311);
  const despres = await pag();
  await q.evaluate(() => { P.impres = P.objectiu; cobra(); aLaBotiga(); }); await q.waitForTimeout(60);
  diu(m && m.tit === 'QUÈ HAS DE FER' && despres === null && await pag() === null, 'des del menú, COM ES JUGA; i amb «ja ho sé, deixa-ho» no surt mai més sola');
}
const ajudaFeta = provaAjuda().catch(e => diu(false, 'l\'explicació: ' + String(e).split('\n')[0]));

let p = await obre();
errorsDe.push(p);

// --- el diccionari ---
const dic = await p.evaluate(() => ({
  error: errorDic, mida: DIC ? DIC.size : 0,
  hi: ['casa', 'cases', 'gats', 'menjo', 'cantaven', 'pinyols', 'avui', 'quatre', 'som'].filter(w => DIC.has(w)),
  noHi: ['xzt', 'barcelona', 'casess'].filter(w => DIC.has(w)),
}));
diu(!dic.error && dic.mida > 150000, `el diccionari es carrega (${dic.mida} formes)`);
diu(dic.hi.length === 9, `hi ha plurals, verbs conjugats i paraules petites (${dic.hi.join(' ')})`);
diu(dic.noHi.length === 0, `no hi ha paraules inventades ni noms propis`);

// Busca dins de la ma la paraula mes llarga que es pot fer (sense comodins).
const BUSCA = `(() => {
  let millor = null;
  for (const w of DIC) {
    const ts = w.match(/qu|ny|./g);
    if (ts.length > P.ma.length || ts.length < 3 || (millor && ts.length <= millor.length)) continue;
    const pool = P.ma.filter(t => !t.comodi); const usats = []; let ok = true;
    for (const t of ts) { const k = pool.findIndex(o => o.l === t); if (k < 0) { ok = false; break } usats.push(pool[k]); pool.splice(k, 1) }
    if (ok && resol(usats).ok) millor = usats;
  }
  return millor;
})()`;

// --- jugar tocant la pantalla ---
// l'objectiu, ben alt: aqui no volem acabar la pagina a la primera paraula
await p.evaluate(() => { novaPartida('lliure', 'PROVA'); P.objectiu = 999999; });
const box = await p.locator('#game').boundingBox();
const aPant = (wx, wy) => [box.x + wx / 420 * box.width, box.y + wy / 580 * box.height];
async function tocaTipus(ids) {
  for (const id of ids) {
    const [cx, cy] = await p.evaluate(id => {
      const n = Math.max(P.ma.length, 8), [w, h] = midaTipus(n), x0 = (W - P.ma.length * (w + 4) + 4) / 2;
      const i = P.ma.findIndex(t => t.id === id);
      return [x0 + i * (w + 4) + w / 2, Y_MA + h / 2];
    }, id);
    const [sx, sy] = aPant(cx, cy);
    await p.mouse.click(sx, sy);
    await p.waitForTimeout(60);
  }
}
let ids = await p.evaluate(`(${BUSCA}||[]).map(t => t.id)`);
await tocaTipus(ids);
let r = await p.evaluate(() => ({ comp: P.comp.map(t => t.l).join(''), n: P.comp.length }));
diu(r.n === ids.length && r.n >= 3, `tocant les lletres de la mà van al componedor («${r.comp}»)`);
const abans = await p.evaluate(() => ({ imp: P.impressions, ma: P.ma.length }));
await p.click('#b2');
await p.waitForFunction(() => state === 'pagina' || state === 'cobra', null, { timeout: 15000 });
r = await p.evaluate(() => ({ impres: P.impres, imp: P.impressions, ma: P.ma.length, fetes: P.fetes, total: P.total }));
diu(r.impres > 0 && r.imp === abans.imp - 1 && r.ma === abans.ma,
  `IMPRIMEIX: la paraula puntua (${r.fetes[0] && r.fetes[0].text}, ${r.impres} punts), gasta una impressió i la mà es torna a omplir`);

// una paraula que no existeix no costa res
await p.evaluate(() => {
  const ts = ['x', 'z', 'q'].map(l => nouTipus(l === 'q' ? 'qu' : l));
  P.ma.splice(0, 3, ...ts); P.comp = ts.slice();
});
await p.click('#b2'); await p.waitForTimeout(150);
r = await p.evaluate(() => ({ state, imp: P.impressions, avis }));
diu(r.state === 'pagina' && r.imp === abans.imp - 1, `una paraula que no existeix es rebutja sense gastar res («${r.avis}»)`);

// descartar
await p.evaluate(() => { P.comp = P.ma.slice(0, 3); });
const idsFora = await p.evaluate(() => P.comp.map(t => t.id));
await p.click('#b1'); await p.waitForTimeout(100);
r = await p.evaluate(fora => ({ desc: P.descarts, ma: P.ma.length, queden: P.ma.filter(t => fora.includes(t.id)).length }), idsFora);
diu(r.desc === 2 && r.ma === 8 && r.queden === 0, `DESCARTA llença les triades, gasta un descart i en treu de noves`);

// el censor: SENSE E no deixa imprimir cap paraula amb E
r = await p.evaluate(() => {
  P.censor = 'sense_e';
  const casa = ['c', 'a', 's', 'a'].map(l => nouTipus(l)), cel = ['c', 'e', 'l'].map(l => nouTipus(l));
  const a = resol(casa), b = resol(cel);
  P.censor = null;
  return { casa: a.ok, cel: b.ok, motiu: b.motiu };
});
diu(r.casa && !r.cel, `el censor SENSE E deixa passar CASA però no CEL («${r.motiu}»)`);

// el comodi fa de la lletra que calgui
r = await p.evaluate(() => {
  const ts = [nouTipus('g'), nouTipus('a', null, true), nouTipus('t')];
  const v = resol(ts);
  return { ok: v.ok, text: v.text };
});
diu(r.ok && r.text && r.text.length === 3, `el comodí fa de la lletra que calgui (G?T → ${r.text && r.text.toUpperCase()})`);

// un segell canvia la puntuacio
r = await p.evaluate(() => {
  const ts = ['c', 'a', 's', 'a'].map(l => nouTipus(l));
  const sense = resol(ts).res.total;
  P.segells = [{ id: 'tinta', n: 0 }];
  const amb = resol(ts).res.total;
  P.segells = [{ id: 'curta', n: 0 }];
  const doble = resol(ts).res.total;
  P.segells = [];
  return { sense, amb, doble };
});
diu(r.amb > r.sense && r.doble === r.sense * 2, `els segells sumen i multipliquen (CASA: ${r.sense}, amb Tinta fresca ${r.amb}, amb Poc i bo ${r.doble})`);

// --- la llavor: la mateixa partida per a tothom ---
r = await p.evaluate(() => {
  const foto = () => {
    novaPartida('lliure', 'LLAVOR-A');
    const ma = P.ma.map(t => t.l).join('');
    P.impres = P.objectiu; cobra(); aLaBotiga();
    return ma + '|' + P.botiga.items.map(i => i && (i.id || i.n || i.k)).join(',') + '|' + censorDe(3);
  };
  const a = foto(), b = foto();
  novaPartida('lliure', 'LLAVOR-B');
  const c = P.ma.map(t => t.l).join('');
  return { a, b, c };
});
diu(r.a === r.b, `la mateixa llavor dona les mateixes lletres, la mateixa botiga i els mateixos censors`);
diu(r.c !== r.a.split('|')[0], `una altra llavor, unes altres lletres`);

// --- la botiga ---
r = await p.evaluate(() => {
  novaPartida('lliure', 'BOTIGA'); P.impres = P.objectiu; cobra();
  const rals0 = P.rals, cobr = P.cobrament.total; aLaBotiga();
  P.rals = 50;
  const it = P.botiga.items[0]; compra(0);
  const teSeg = P.segells.length === 1 && P.segells[0].id === it.id;
  const canvi0 = P.botiga.items[1].id; canvia();
  const pg = P.pagina; seguentPagina();
  return { cobr, rals0, teSeg, rals: P.rals, pag: P.pagina, pg, state };
});
diu(r.cobr >= 3 && r.teSeg, `en acabar una pàgina es cobren rals (${r.cobr}) i a la botiga es pot comprar un segell`);
diu(r.pag === r.pg + 1 && r.state === 'pagina', `SEGÜENT PÀGINA porta a la pàgina següent`);

// un sol toc a la botiga i el segell ja es teu (abans en calien dos, i amb un
// semblava que ja el tenies)
{
  await p.evaluate(() => { novaPartida('lliure', 'BOTIGA2'); P.impres = P.objectiu; cobra(); aLaBotiga(); P.rals = 50; });
  const id = await p.evaluate(() => P.botiga.items[0].id);
  await p.waitForTimeout(100);
  const bb = await p.locator('#game').boundingBox();           // el marcador pot haver mogut el canvas
  await p.mouse.click(bb.x + (16 + 95) / 420 * bb.width, bb.y + (176 + 18 + 55) / 580 * bb.height);   // el mig de la primera casella
  await p.waitForTimeout(150);
  const s = await p.evaluate(() => ({ segells: P.segells.map(x => x.id), venut: !!P.botiga.items[0].venut, rals: P.rals }));
  diu(s.segells.includes(id) && s.venut && s.rals < 50, `a la botiga, un sol toc compra el segell (${id})`);
}

// --- les millores de la botiga: duren tota la partida i no ocupen lloc ---
{
  const r = await p.evaluate(() => {
    novaPartida('lliure', 'MILLORA'); P.impres = P.objectiu; cobra(); aLaBotiga(); P.rals = 50;
    const hiEs = P.botiga.items[4] && P.botiga.items[4].tipus === 'millora';
    P.botiga.items[4] = { tipus: 'millora', k: 'impr', preu: 10 };
    compra(4);
    const segells = P.segells.length;
    seguentPagina();
    const imp = P.impressions;
    P.millores.lloc = 1;
    const max = maxSegells();
    return { hiEs, imp, rals: P.rals, segells, max };
  });
  diu(r.hiEs && r.imp === 5 && r.rals === 40 && r.segells === 0 && r.max === 6,
    `a la botiga hi ha una millora per sempre: la premsa més gran dona 5 impressions a cada pàgina i no ocupa lloc de segell; el prestatge, 6 segells`);
}

// --- plegar: sense descarts, el boto de l'esquerra acaba la partida ---
{
  await p.evaluate(() => { novaPartida('lliure', 'PLEGA'); P.descarts = 0; P.total = 321; });
  await p.waitForTimeout(150);
  const text = await p.evaluate(() => document.getElementById('b1').textContent);
  await p.locator('#b1').dispatchEvent('pointerdown');
  await p.waitForTimeout(100);
  await p.click('#plega-no');
  const segueix = await p.evaluate(() => state);
  await p.locator('#b1').dispatchEvent('pointerdown');
  await p.waitForTimeout(100);
  enviats.length = 0;
  await p.click('#plega-si');
  await p.waitForTimeout(1500);
  if (await p.$('#rec-ok')) { await p.fill('#rec-nom', 'TST'); await p.click('#rec-ok'); }
  await p.waitForTimeout(500);
  const fi = await p.evaluate(() => ({ state, msg: document.getElementById('msg').textContent }));
  diu(text === 'PLEGA' && segueix === 'pagina' && fi.state === 'over' && /TANCAT/.test(fi.msg) && enviats.some(u => /records\/impremta$/.test(u)),
    `sense descarts, el botó diu PLEGA; «no» deixa seguir i «sí» acaba la partida i l'apunta (${text})`);
}

// --- plegar quan vulguis: l'enllaç de sota, encara que quedin descarts ---
{
  await p.evaluate(() => { novaPartida('lliure', 'PLEGA2'); P.total = 222; });
  await p.waitForTimeout(150);
  const abans = await p.evaluate(() => ({ desc: P.descarts, vis: getComputedStyle(document.getElementById('plega')).visibility, b1: document.getElementById('b1').textContent }));
  await p.click('#plega'); await p.waitForTimeout(100);
  const pregunta = await p.evaluate(() => /VOLS PLEGAR/.test(document.getElementById('msg').textContent) && state === 'pagina');
  await p.click('#plega-no'); await p.waitForTimeout(50);
  const segueix = await p.evaluate(() => state);
  await p.click('#plega'); await p.waitForTimeout(100);
  enviats.length = 0;
  await p.click('#plega-si');
  await p.waitForTimeout(1500);
  if (await p.$('#rec-ok')) { await p.fill('#rec-nom', 'TST'); await p.click('#rec-ok'); }
  await p.waitForTimeout(500);
  const fi = await p.evaluate(() => ({ state, msg: document.getElementById('msg').textContent, vis: getComputedStyle(document.getElementById('plega')).visibility }));
  diu(abans.desc > 0 && abans.b1 === 'DESCARTA' && abans.vis === 'visible' && pregunta && segueix === 'pagina' && fi.state === 'over' && /TANCAT/.test(fi.msg) && enviats.some(u => /records\/impremta$/.test(u)) && fi.vis === 'hidden',
    `amb descarts i tot, l'enllaç «acaba la partida» de sota pregunta, «no» deixa seguir i «sí» l'acaba i l'apunta; un cop acabada, l'enllaç ja no hi és`);
}

// --- la partida del dia: una sola vegada a la taula del dia ---
const dia = await p.evaluate(() => diaAvui());
enviats.length = 0;
await p.evaluate(() => { localStorage.removeItem('impremta-dia'); novaPartida('dia', 'DIA-' + diaAvui()); P.total = 777; perd(); });
await p.waitForSelector('#rec-ok', { timeout: 8000 }).catch(() => {});
if (await p.$('#rec-ok')) { await p.fill('#rec-nom', 'TST'); await p.click('#rec-ok'); }
await p.waitForTimeout(800);
const primer = enviats.slice();
enviats.length = 0;
await p.evaluate(() => { hideMsg(); novaPartida('dia', 'DIA-' + diaAvui()); P.total = 999; perd(); });
await p.waitForTimeout(2000);
const segon = await p.evaluate(() => ({ fora: P.fora, text: document.getElementById('msg').textContent }));
diu(primer.length === 1 && primer[0].endsWith('/records/impremta_dia/' + dia),
  `la partida del dia s'apunta només a la taula d'avui, separada de la de sempre (${primer.map(u => u.replace(/.*records/, '…')).join(' ')})`);
diu(enviats.length === 0 && segon.fora && /no compta/.test(segon.text), `tornar-la a jugar el mateix dia ja no compta`);

// el quadre final porta els enllaços per reptar, amb la llavor de la partida
r = await p.evaluate(() => [...document.querySelectorAll('#msg .reptes a')].map(a => a.getAttribute('href')));
diu(r.length === 3 && /t\.me\/share/.test(r[0]) && /wa\.me/.test(r[1]) && decodeURIComponent(r[0]).includes('repte=DIA-' + dia),
  `en acabar hi ha REPTA PER TELEGRAM, PER WHATSAPP i COPIA L'ENLLAÇ, amb la llavor de la partida`);
diu(await p.$('a[data-menu-jocs]') !== null, `i el botó de tornar al menú`);

// --- tornar a entrar amb la del dia feta: no es torna a començar sola ---
{
  // el que hi havia abans: la del dia acabada (777) i la repetida (999)
  await p.evaluate(() => { hideMsg(); state = 'inici'; P = null; updateHUD(); });
  await p.waitForTimeout(150);
  // el botó PARTIDA DEL DIA és el penúltim gros del menú
  const toca = async quin => {
    const [x, y] = await p.evaluate(quin => {
      const bt = zones.filter(z => z.w === W - 60 && z.h > 40), z = bt[bt.length - quin];
      const r = c.getBoundingClientRect();
      return [r.left + (z.x0 + z.w / 2) / W * r.width, r.top + (z.y0 + z.h / 2) / H * r.height];
    }, quin);
    await p.mouse.click(x, y); await p.waitForTimeout(100);
  };
  const feta = await p.evaluate(() => fetaAvui(diaAvui()));
  await toca(2);
  const pregunta = await p.evaluate(() => ({ state, text: document.getElementById('msg').textContent, vis: document.getElementById('msg').style.display }));
  await toca(1);   // tocant el menú de sota (PARTIDA LLIURE) amb la pregunta oberta, no passa res
  const quiet = await p.evaluate(() => state);
  await p.click('#rep-no'); await p.waitForTimeout(100);
  const no = await p.evaluate(() => ({ state, vis: document.getElementById('msg').style.display }));
  diu(feta === 777 && pregunta.state === 'inici' && pregunta.vis === 'block' && /JA LA TENS FETA/.test(pregunta.text) && /777/.test(pregunta.text) &&
      quiet === 'inici' && no.state === 'inici' && no.vis === 'none',
    `amb la del dia feta, PARTIDA DEL DIA (JA JUGADA) no la torna a començar: diu que la vas fer amb ${feta} punts i pregunta; «no» et deixa al menú`);
  await toca(2); await p.click('#rep-si'); await p.waitForTimeout(1300);
  const si = await p.evaluate(() => ({ state, fora: P && P.fora, desat: JSON.parse(localStorage.getItem('impremta-partida') || 'null') }));
  // la portada: la repetida a mig fer no fa que la d'avui surti A MIG FER
  // Durant el concurs de Nadal (de l'1 al 24 de desembre, i la lliga descansa del 30 de novembre al
  // 27), a ELS JOCS D'AVUI només hi ha els sis jocs del concurs i la Impremta no hi surt: la portada
  // es mira com si fos el 24 de novembre, amb la partida d'avui passada a aquell dia.
  const FORA_CONCURS = '2026-11-24', ambNadal = dia >= '2026-11-30' && dia <= '2026-12-27';
  const desat = await p.evaluate(() => ({ d: localStorage.getItem('impremta-dia'), p: localStorage.getItem('impremta-partida') }));
  if (ambNadal) await p.evaluate(([dia, nou]) => {
    localStorage.setItem('impremta-dia', nou);
    const x = localStorage.getItem('impremta-partida');
    if (x) localStorage.setItem('impremta-partida', x.split('DIA-' + dia).join('DIA-' + nou));
  }, [dia, FORA_CONCURS]);
  const q = await p.context().newPage();
  if (ambNadal) await q.clock.setFixedTime(new Date(FORA_CONCURS + 'T12:00:00'));
  await q.goto(URL_JOC.replace('impremta.html', 'index.html')); await q.waitForTimeout(400);
  const fila = await q.evaluate(() => { const a = [...document.querySelectorAll('#avui-llista a')].find(a => a.getAttribute('href') === 'impremta.html'); return a && a.querySelector('.est').textContent; });
  await q.close();
  await p.evaluate(d => { localStorage.setItem('impremta-dia', d.d); if (d.p != null) localStorage.setItem('impremta-partida', d.p); }, desat);
  diu(si.state === 'pagina' && si.fora && si.desat && si.desat.P.fora && fila === '✓ FET',
    `«repeteix-la» la torna a començar, però no compta, i a la portada la d'avui segueix dient ${fila}`);
}

// --- el repte: l'enllac obre la mateixa partida ---
const p2 = await obre('#repte=K7Q2PX&n=CRE&p=12340&c=4&g=2');
errorsDe.push(p2);
await p2.waitForTimeout(3800);
const box2 = await p2.locator('#game').boundingBox();
// el boto del repte es el primer de la portada del joc
await p2.mouse.click(box2.x + box2.width / 2, box2.y + (274 + 37) / 580 * box2.height);
await p2.waitForTimeout(200);
r = await p2.evaluate(() => ({ state, llavor: P && P.llavor, repte: P && P.repte && P.repte.n, ma: P && P.ma.map(t => t.l).join('') }));
const maRepte = await p.evaluate(() => { novaPartida('lliure', 'K7Q2PX'); return P.ma.map(t => t.l).join(''); });
diu(r.state === 'pagina' && r.llavor === 'K7Q2PX' && r.repte === 'CRE' && r.ma === maRepte,
  `l'enllaç del repte obre la mateixa partida (les mateixes lletres: ${r.ma && r.ma.toUpperCase()})`);
await p2.evaluate(() => { P.total = 20000; perd(); });
await p2.waitForTimeout(1500);
if (await p2.$('#rec-ok')) { await p2.fill('#rec-nom', 'TST'); await p2.click('#rec-ok'); }
await p2.waitForTimeout(800);
r = await p2.evaluate(() => document.getElementById('msg').textContent);
diu(/REPTE DE CRE/.test(r) && /GUANYAT/.test(r), `en acabar el repte diu qui ha guanyat`);

// --- cap ma sense vocals ---
// Moltes partides, i a cada pagina es descarta i s'imprimeix a l'atzar fins
// que s'acaba la bossa: cada ma ha de tenir dues vocals i dues consonants
// mentre a la pila n'hi quedin.
r = await p.evaluate(() => {
  let mans = 0, dolentes = [], semblants = 0;
  const comprova = () => {
    mans++;
    const v = P.ma.filter(esVocal).length, c = P.ma.length - v;
    const pilaV = P.pila.filter(esVocal).length, pilaC = P.pila.length - pilaV;
    if ((v < 2 && pilaV > 0) || (c < 2 && pilaC > 0)) dolentes.push(P.ma.map(t => t.l).join(''));
  };
  for (let k = 0; k < 150; k++) {
    novaPartida('lliure', 'VOCALS' + k);
    comprova();
    for (let d = 0; d < 6 && P.pila.length; d++) {
      P.comp = P.ma.slice(0, 1 + (k + d) % P.ma.length); P.descarts = 9; descarta(); comprova();
    }
  }
  // la mateixa llavor, la mateixa ma
  for (let k = 0; k < 20; k++) {
    novaPartida('lliure', 'IGUAL' + k); const a = P.ma.map(t => t.l).join('');
    novaPartida('lliure', 'IGUAL' + k); if (a === P.ma.map(t => t.l).join('')) semblants++;
  }
  return { mans, dolentes, semblants };
});
diu(r.dolentes.length === 0, `cap mà sense dues vocals i dues consonants (${r.mans} mans` +
  (r.dolentes.length ? `; dolentes: ${r.dolentes.slice(0, 3).join(' ')}` : '') + ')');
diu(r.semblants === 20, `i la mateixa llavor segueix donant la mateixa mà`);

// --- sortir a mig fer i tornar ---
// Abans, tornant al menu a mitja partida, es perdia amb tots els punts.
{
  const q = await obre();
  errorsDe.push(q);
  await q.waitForTimeout(3600);
  await q.evaluate(`(() => {
    novaPartida('lliure', 'DESA'); P.objectiu = 1;
    P.comp = ${BUSCA}; imprimeix();
  })()`);
  await q.waitForFunction(() => state === 'cobra', null, { timeout: 15000 });
  await q.evaluate(() => { aLaBotiga(); P.rals = 50; compra(3); if (state === 'paquet') triaPaquet(0); seguentPagina(); P.objectiu = 999999; });
  await q.evaluate(`(() => { P.comp = ${BUSCA}; imprimeix(); })()`);
  await q.waitForFunction(() => state === 'pagina' && !anim, null, { timeout: 15000 });
  const abans = await q.evaluate(() => { desaPartida(); return {
    total: P.total, cap: P.capitol, pag: P.pagina, imp: P.impressions, rals: P.rals,
    ma: P.ma.map(t => t.l + (t.e || '')).join(), caixa: P.caixa.length, pila: P.pila.length }; });
  await q.reload();
  await q.waitForFunction(() => DIC !== null || errorDic, null, { timeout: 30000 });
  await q.waitForTimeout(3600);
  const hiEs = await q.evaluate(() => state === 'inici' && !!partidaDesada());
  diu(hiEs, `en tornar al joc, la partida a mig fer hi és (${abans.total} punts, capítol ${abans.cap}, pàgina ${abans.pag})`);
  const bq = await q.locator('#game').boundingBox();
  await q.mouse.click(bq.x + bq.width / 2, bq.y + (262 + 33) / 580 * bq.height);    // CONTINUA, el primer boto
  await q.waitForTimeout(200);
  const despres = await q.evaluate(() => ({
    total: P.total, cap: P.capitol, pag: P.pagina, imp: P.impressions, rals: P.rals,
    ma: P.ma.map(t => t.l + (t.e || '')).join(), caixa: P.caixa.length, pila: P.pila.length,
    mateixos: P.ma.every(t => P.caixa.includes(t)) }));
  diu(JSON.stringify({ ...abans }) === JSON.stringify({ ...despres, mateixos: undefined }) && despres.mateixos,
    `CONTINUA la torna tal com era: punts, pàgina, rals, la mà i la caixa`);
  await q.evaluate(`(() => { P.comp = ${BUSCA}; imprimeix(); })()`);
  await q.waitForFunction(() => (state === 'pagina' || state === 'cobra') && !anim, null, { timeout: 15000 });
  const segueix = await q.evaluate(t => P.total > t, abans.total);
  diu(segueix, 'i s\'hi pot seguir imprimint');
  await q.evaluate(() => { perd(); });
  await q.waitForTimeout(1500);
  if (await q.$('#rec-ok')) { await q.fill('#rec-nom', 'TST'); await q.click('#rec-ok'); }
  diu(await q.evaluate(() => partidaDesada() === null), 'quan la partida s\'acaba, ja no queda desada');
}

// --- partides senceres amb un jugador automatic ---
// Juga com algu que comença: de les paraules que pot fer, una de les mes
// llargues fins a sis lletres, i compra segells quan pot.
r = await p.evaluate(() => {
  const llista = [];
  for (const w of DIC) { const ts = w.match(/qu|ny|./g); if (ts.length <= 6 && ts.length >= 3) llista.push(ts) }
  function millor() {
    const out = [];
    for (const ts of llista) {
      if (ts.length > P.ma.length) continue;
      const pool = P.ma.slice(); const usats = []; let ok = true;
      for (const t of ts) { let k = pool.findIndex(o => !o.comodi && o.l === t); if (k < 0) k = pool.findIndex(o => o.comodi); if (k < 0) { ok = false; break } usats.push(pool[k]); pool.splice(k, 1) }
      if (ok) out.push(usats);
    }
    out.sort((a, b) => b.length - a.length);
    for (const u of out.slice(0, 40)) { const v = resol(u); if (v.ok) return u }
    return null;
  }
  const res = [];
  for (let k = 0; k < 4; k++) {
    novaPartida('lliure', 'PILOT' + k);
    let voltes = 0;
    while (state !== 'over' && voltes++ < 400) {
      if (state === 'pagina') {
        const u = millor();
        if (u && (u.length >= 4 || P.descarts === 0)) { P.comp = u; anim = { r: resol(u) }; aplicaImpressio() }
        else if (P.descarts > 0) { P.comp = P.ma.filter(t => !u || !u.includes(t)).slice(0, 5); if (!P.comp.length) P.comp = P.ma.slice(0, 3); descarta() }
        else perd();
      } else if (state === 'cobra') {
        aLaBotiga();
        for (let i = 0; i < 2; i++) if (P.botiga.items[i] && P.botiga.items[i].preu <= P.rals && P.segells.length < 5) compra(i);
        if (state === 'paquet') triaPaquet(0);
        seguentPagina();
      }
    }
    res.push({ g: (P.capitol - 1) * 3 + P.pagina, cap: P.capitol, state, total: P.total });
  }
  return res;
});
diu(r.every(x => x.state === 'over'), `les partides s'acaben (pàgines ${r.map(x => x.g).join(', ')})`);
diu(r.every(x => x.g >= 3), `ningú no perd a la primera pàgina: com a mínim fins a la ${Math.min(...r.map(x => x.g))}`);

await ajudaFeta;
const errors = errorsDe.flatMap(q => q.errors);
diu(errors.length === 0, errors.length ? 'error de JavaScript: ' + errors[0] : 'cap error de JavaScript');

console.log(malament ? `\n${malament} coses malament` : '\nLa Impremta, bé');
await b.close();
servidor.close();
process.exit(malament ? 1 : 0);
