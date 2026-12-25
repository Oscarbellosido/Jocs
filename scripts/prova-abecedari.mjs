// Comprova L'Abecedari: que les definicions estiguin ben fetes (cada
// resposta comença per la seva lletra o la conté, cap no es repeteix, cap
// definicio no du la resposta a dins), que la roda del dia sigui la mateixa
// per a tothom i no repeteixi paraules, i que es jugui tocant: encertar,
// fallar, passar paraula, el rellotge, desar i continuar, i les dues taules.
// I la dificil d'avui: les seves definicions, que diu quantes lletres te, que
// es fa a estones i que va a la seva taula.
//
//   node scripts/prova-abecedari.mjs

import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const ARREL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const URL_JOC = 'file://' + resolve(ARREL, 'abecedari.html');

let malament = 0;
function diu(be, text) { if (!be) malament++; console.log(`${be ? '✓' : '✗'} ${text}`); }

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
const enviats = [];
await ctx.route('**/jocs-records*/**', r => {
  const q = r.request();
  if (q.method() === 'POST') enviats.push({ url: q.url(), ...JSON.parse(q.postData() || '{}') });
  r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: q.method() === 'POST' ? '{"ok":true,"posicio":1,"top":[]}' : '[]' });
});
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', e => errors.push(String(e)));
await p.goto(URL_JOC);
await p.evaluate(() => { localStorage.clear(); localStorage.setItem('jugador', 'TST'); });
await p.reload();
await p.waitForTimeout(500);
// treu la taula de l'entrada, si hi és
const netejaEntrada = () => p.evaluate(() => document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }));

// ---------- 1. les definicions ----------
const dades = await p.evaluate(() => {
  const mal = [], vist = {};
  for (const L of ORDRE) for (const q of POOLS[L]) {
    const n = pla(q.resp);
    if (L === 'Ç' ? !q.resp.includes('ç') : !n.includes(pla(L))) mal.push('sense la lletra: ' + L + ' ' + q.resp);
    if (vist[n] && vist[n] !== L) mal.push('repetida: ' + q.resp);
    vist[n] = L;
    const mots = q.def.toLowerCase().split(/[^a-zà-úçïü·]+/).map(pla);
    if (mots.some(m => m === n || (n.length >= 5 && m.startsWith(n.slice(0, 5))))) mal.push('la definició la conté: ' + q.resp);
    if (q.def.length < 8 || q.def.length > 140) mal.push('definició massa ' + (q.def.length < 8 ? 'curta' : 'llarga') + ': ' + q.resp);
  }
  return { mal, lletres: ORDRE.length, mides: ORDRE.map(L => POOLS[L].length), total: ORDRE.reduce((n, L) => n + POOLS[L].length, 0),
    comenca: comencaPer('A', { resp: 'abella' }), conte: !comencaPer('Ç', { resp: 'plaça' }) && !comencaPer('Y', { resp: 'canya' }) && !comencaPer('Z', { resp: 'onze' }) };
});
diu(dades.lletres === 25, 'la roda té 25 lletres, de la A a la Z amb la Ç i sense la K ni la W');
diu(Math.min(...dades.mides) >= 30, `cada lletra té prou paraules (${Math.min(...dades.mides)} a ${Math.max(...dades.mides)}; ${dades.total} definicions)`);
diu(!dades.mal.length, 'cada resposta comença per la seva lletra o la conté, cap es repeteix i cap definició la du a dins' + (dades.mal.length ? ': ' + dades.mal.slice(0, 5).join(' | ') : ''));
diu(dades.comenca && dades.conte, 'diu «COMENÇA PER» o «CONTÉ LA» segons la paraula');
diu(await p.evaluate(() => esBona('canco', { resp: 'cançó', alts: [] }) && esBona('INTELLIGENT', { resp: 'intel·ligent', alts: [] }) &&
  esBona('zigzag', POOLS.Z.find(q => q.resp === 'ziga-zaga')) && !esBona('canso', { resp: 'cançó', alts: [] })),
  'no cal posar accents ni la ç ni la l·l: «canco» val per «cançó»');
diu(await p.evaluate(() => {
  const totes = [...ORDRE.flatMap(L => POOLS[L]), ...ORDRE.flatMap(L => POOLS_D[L])], resp = new Set(totes.map(q => pla(q.resp)));
  const q = r => totes.find(x => x.resp === r);
  return Object.keys(FEMENI).every(m => resp.has(m)) && Object.values(FEMENI).every(f => !resp.has(pla(f))) &&
    esBona('infermera', q('infermer')) && esBona('metgessa', q('metge')) && esBona('TOSSUDA', q('tossut')) &&
    esBona('infermer', q('infermer')) && !esBona('reina', q('rei')) && !esBona('infermeres', q('infermer'));
}), 'el femení també val («infermera» per «infermer»), però no quan la definició diu home («reina» per «rei»)');

// ---------- 2. la roda del dia ----------
const roda = await p.evaluate(() => {
  const a = rodaDia(5).map(q => q.resp).join(), b2 = rodaDia(5).map(q => q.resp).join(), c = rodaDia(6).map(q => q.resp).join();
  // una paraula no torna fins que han sortit totes les de la seva lletra:
  // les de la primera tanda mentre nomes hi havia aquelles, i des que n'hi ha
  // de noves, totes
  let repeteix = 0;
  for (const L of ORDRE) for (let t = 0; t < TANDES.length; t++) {
    const des = TANDES[t][0], quantes = TANDES.slice(0, t + 1).reduce((s, x) => s + llegeixPools(x[1])[L].length, 0), vistes = new Set();
    const fins = t + 1 < TANDES.length ? Math.min(des + quantes, TANDES[t + 1][0]) : des + quantes;
    for (let n = des; n < fins; n++) { const r = POOLS[L][indexDia(L, n)].resp; if (vistes.has(r)) repeteix++; vistes.add(r); }
    if (t + 1 === TANDES.length && vistes.size !== POOLS[L].length) repeteix++;
  }
  // vint practiques: cap paraula de la d'avui ni de les dels 30 dies que venen
  const properes = ORDRE.map((L, i) => new Set(Array.from({ length: 31 }, (_, k) => rodaDia(numero + k)[i].resp)));
  const prac = Array.from({ length: 20 }, () => rodaPractica(numero));
  return { igual: a === b2, diferent: a !== c, repeteix, practica: prac.every(r => r.length === 25 && r.every((q, i) => q.resp && !properes[i].has(q.resp))), numero, dia };
});
diu(roda.igual && roda.diferent, 'la roda del dia surt sempre igual (per a tothom) i l\'endemà és una altra');
diu(roda.repeteix === 0, 'una paraula no torna a sortir fins que no han sortit totes les de la seva lletra');
diu(roda.practica, 'la de pràctica no porta cap paraula de la d\'avui ni de les dels 30 dies que vénen');
// Les tandes: afegir paraules no pot canviar cap roda que ja s'hagi jugat (la
// partida desada no porta les paraules escrites). La formula d'aqui es la que
// hi havia abans de la segona tanda, escrita a part.
const tandes = await p.evaluate(() => {
  const mira = (T, P, index) => {
    const mal = [];
    const vella = (L, n) => { const ps = llegeixPools(T[0][1])[L], o = barreja(mulberry(hashText(T[0][2] + L)), ps.map((_, i) => i)); return ps[o[(n - 1) % ps.length]].resp; };
    for (const L of ORDRE) {
      const surt = n => P[L][index(L, n)].resp;
      for (let n = 1; n < T[1][0]; n++) if (surt(n) !== vella(L, n)) mal.push(`${L} #${n} ha canviat`);
      const noves = new Set(llegeixPools(T[1][1])[L].map(q => q.resp)), des = T[1][0];
      for (let k = 0; k < noves.size; k++) if (!noves.has(surt(des + k))) mal.push(`${L} #${des + k} encara no és nova`);
      // i acabades les noves, les d'abans segueixen on eren
      for (let k = 0; k < 10; k++) if (surt(des + noves.size + k) !== vella(L, des + k)) mal.push(`${L}: les d'abans no segueixen on eren`);
    }
    return { mal, menys: Math.min(...ORDRE.map(L => llegeixPools(T[1][1])[L].length)), des: T[1][0] };
  };
  return [mira(TANDES, POOLS, indexDia), mira(TANDES_D, POOLS_D, indexDif)];
});
diu(tandes.every(t => !t.mal.length), `les rodes ja jugades no canvien, i des de la #${tandes[0].des} (la difícil, #${tandes[1].des}) surten primer les paraules noves, com a mínim ${tandes[0].menys} dies (${tandes[1].menys}), i després segueixen les d'abans` +
  (tandes.some(t => t.mal.length) ? ': ' + tandes.flatMap(t => t.mal).slice(0, 5).join(' | ') : ''));
diu(roda.numero >= 1, `la d'avui és la #${roda.numero} (${roda.dia})`);

// ---------- 3. jugar tocant ----------
await netejaEntrada();
diu(await p.evaluate(() => state === 'inici' && !!document.getElementById('b-comenca')), 'en entrar, explica com es juga i espera que premis COMENÇA');
const t0 = await p.evaluate(() => R.temps);
await p.waitForTimeout(600);
diu(await p.evaluate(t => R.temps === t, t0), 'mentre no comences, el rellotge no corre');
await p.tap('#b-comenca');
const escriu = async paraula => { for (const ch of paraula.toUpperCase()) await p.tap(`.k[data-t="${ch}"]`); };
const primera = await p.evaluate(() => R.lletres[0].resp);
await escriu(await p.evaluate(() => pla(R.lletres[0].resp).toUpperCase()));
await p.tap('#respon');
await p.waitForTimeout(150);
let e = await p.evaluate(() => ({ estat: R.estat[0], cur: R.cur, verd: document.querySelectorAll('.ll')[0].classList.contains('be') }));
diu(e.estat === 1 && e.cur === 1 && e.verd, `escrivint ${primera.toUpperCase()} amb el teclat i RESPON, la A es posa verda i passa a la B`);
await escriu('XXX'); await p.tap('.k[data-t="⌫"]');
diu(await p.evaluate(() => R.escrit === 'XX'), 'la tecla ⌫ esborra l\'última lletra');
await p.tap('#respon');
await p.waitForTimeout(100);
const fallada = await p.evaluate(() => ({ estat: R.estat[1], state, def: document.getElementById('def').textContent, resp: R.lletres[1].resp, t: R.temps }));
diu(fallada.estat === 2 && fallada.state === 'revela' && fallada.def.includes(fallada.resp.toUpperCase()), `fallant, la B es posa vermella i diu quina era (${fallada.def})`);
await p.waitForTimeout(1000);
diu(await p.evaluate(t => Math.abs(R.temps - t) < .05, fallada.t), 'mentre ensenya la resposta, el rellotge s\'atura');
await p.waitForTimeout(1500);
diu(await p.evaluate(() => state === 'joc' && R.cur === 2), 'i després passa a la lletra següent');
await p.tap('#passa');
diu(await p.evaluate(() => R.estat[2] === 0 && R.cur === 3), 'PASSA PARAULA deixa la C per més tard i va a la següent');
diu(await p.evaluate(() => esBona('anything', R.lletres[0]) === false && comencaPer(R.lletres[3].L, R.lletres[3]) === false && document.getElementById('mode').textContent === 'CONTÉ LA'),
  'a la Ç diu «CONTÉ LA»');
// la volta: després de la Z torna a la C, que havia passat
await p.evaluate(() => { for (let i = 3; i < 25; i++) R.estat[i] = 1; R.cur = 24; R.estat[24] = 0; });
await p.tap('#passa');
diu(await p.evaluate(() => R.cur === 2), 'acabada la volta, torna a les que havies passat');

// ---------- 4. desar i continuar: el rellotge de la normal no s'atura ----------
// (l'usuari: la gent parava el rellotge per pensar, o sortia a buscar la resposta)
const curAbans = await p.evaluate(() => { R.temps = 100; desaDia(); return R.cur; });
await p.reload(); await p.waitForTimeout(500); await netejaEntrada();
const cont = await p.evaluate(() => ({ state, estat: R.estat.slice(0, 3), temps: R.temps, cur: R.cur, txt: document.getElementById('msg').textContent }));
diu(cont.state === 'inici' && cont.estat.join() === '1,2,0' && cont.temps < 100 && cont.temps > 90 && /CONTINUA/.test(cont.txt) && /no s'atura/.test(cont.txt),
  `tancant i tornant-hi, la roda d'avui hi és, però el rellotge ha seguit corrent (${cont.temps.toFixed(1)} de 100)`);
diu(cont.cur !== curAbans, 'i la paraula que tenies a la vista ha passat a la volta següent');
let tc = await p.evaluate(() => R.temps); await p.waitForTimeout(600);
diu(await p.evaluate(t => R.temps < t - .3, tc), 'amb el quadre de CONTINUA, el rellotge també corre');
await p.tap('#b-comenca');
diu(await p.evaluate(() => { const b = document.getElementById('rec-pausa'); return !b || getComputedStyle(b).display === 'none'; }), 'a la roda normal no hi ha botó de pausa');
await p.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p', bubbles: true })));
tc = await p.evaluate(() => R.temps); await p.waitForTimeout(500);
diu(await p.evaluate(t => !paused && R.temps < t - .2 && document.getElementById('def').textContent !== 'PAUSA', tc), 'ni amb la P del botó ni amb Escape: el rellotge no s\'atura');
await p.keyboard.press('Escape');
diu(await p.evaluate(() => !paused), '(Escape tampoc)');
await p.keyboard.press('p');
diu(await p.evaluate(() => !paused && R.escrit === 'P'), 'la P del teclat de l\'ordinador s\'escriu');
await p.keyboard.press('Backspace');
// sortir de l'app: el rellotge corre i la paraula passa
const fo = await p.evaluate(() => {
  const cur = R.cur, t = R.temps;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
  document.dispatchEvent(new Event('visibilitychange'));
  const passada = R.cur !== cur && !paused;
  fora -= 30000;                                    // com si hi hagués estat 30 segons fora
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  document.dispatchEvent(new Event('visibilitychange'));
  return { passada, perdut: t - R.temps, paused };
});
diu(fo.passada && fo.perdut > 29 && fo.perdut < 32 && !fo.paused, `sortint de l'app, la paraula passa i el rellotge segueix (${fo.perdut.toFixed(1)} s menys per 30 s fora)`);
// tancada més estona que el temps que quedava: en tornar, ja s'ha acabat
// (en recarregar, la pàgina es desa sola en sortir: després es retoca com si fes un minut que és tancada)
await p.evaluate(() => { R.temps = 20; addEventListener('pagehide', () => { const k = clauDe('dia', dia), d = JSON.parse(localStorage.getItem(k)); d.t -= 60000; localStorage.setItem(k, JSON.stringify(d)); }); });
await p.reload(); await p.waitForTimeout(1200); await netejaEntrada();
diu(await p.evaluate(() => R.fi && state === 'fi' && R.temps === 0), 'si la tanques i el temps s\'acaba mentre és tancada, en tornar ja està acabada');
// per a la resta de la prova, una roda d'avui nova a mig fer (amb temps de sobres)
await p.evaluate(() => { const treu = () => { localStorage.removeItem(clauDe('dia', dia)); localStorage.removeItem('abecedari-stats'); }; addEventListener('pagehide', treu); document.addEventListener('visibilitychange', treu); });
await p.reload(); await p.waitForTimeout(500); await netejaEntrada();
await p.tap('#b-comenca');
await p.evaluate(() => { R.estat = R.estat.map((e, i) => i === 1 ? 2 : i === 2 || i === 24 ? 0 : 1); R.respostes[1] = 'xx'; R.cur = 2; desaDia(); pinta(); });

// ---------- 5. acabar: punts i taules ----------
enviats.length = 0;
await p.evaluate(() => { R.estat[24] = 1; const c = R.lletres[2]; R.escrit = c.resp; });
await p.tap('#respon');
await p.waitForTimeout(800);
for (let i = 0; i < 30 && !await p.$('#rec-ok'); i++) await p.waitForTimeout(100);
if (await p.$('#rec-ok')) await p.click('#rec-ok');
await p.waitForTimeout(800);
const fi = await p.evaluate(() => ({ state, fi: R.fi, punts: punts(), segons: Math.ceil(R.temps), txt: document.getElementById('msg').textContent, stats }));
diu(fi.state === 'fi' && fi.punts === 2400 + fi.segons && fi.segons > 90, `acabant la roda: 24 encerts × 100 + ${fi.segons} segons que sobren = ${fi.punts} punts`);
diu(/24 de 25/.test(fi.txt) && /1 fallada/.test(fi.txt), 'el quadre del final diu els encerts i les fallades');
diu(/vas posar XX/.test(fi.txt), 'i ensenya les que has fallat, amb la definició, la resposta i el que havies posat');
const dia = await p.evaluate(() => dia);
diu(enviats.some(x => x.url.includes('abecedari_dia/' + dia) && x.punts === fi.punts),
  'els punts van a la taula d\'avui (' + enviats.map(x => x.url.split('/records/')[1] + ' ' + x.punts).join(', ') + ')');
diu(enviats.some(x => /records\/abecedari$/.test(x.url) && x.punts === fi.stats.encerts), `i els encerts, als de sempre (${fi.stats.encerts})`);
diu(await p.evaluate(() => { const tx = textCompartir().toLowerCase(); return /ENVIA A TELEGRAM/.test(document.getElementById('msg').textContent) && /🟢/.test(tx) && !R.lletres.some(q => q.resp.length > 3 && tx.includes(q.resp)); }),
  'es pot enviar el resultat al grup, amb els colors i sense les paraules');
diu(fi.stats.jugades === 1 && fi.stats.encerts === 24, 'les estadístiques compten la roda d\'avui');
// tornar-hi: ja està feta
enviats.length = 0;
await p.reload(); await p.waitForTimeout(1200); await netejaEntrada();
diu(await p.evaluate(() => state === 'fi' && !document.getElementById('b-comenca') && stats.jugades === 1), 'tornant-hi el mateix dia, ja està feta i no es pot tornar a començar');
diu(!enviats.length, 'i no es torna a apuntar a la taula');
// la de pràctica no compta
await p.click('#b-prac');
diu(await p.evaluate(() => mode === 'practica' && state === 'joc' && R.temps > TEMPS - 1), 'PRÀCTICA obre una roda nova, que no compta');
await p.evaluate(() => { R.temps = .05; });
await p.waitForTimeout(800);
diu(await p.evaluate(() => state === 'fi' && /PRÀCTICA/.test(document.getElementById('msg').textContent) && stats.jugades === 1),
  'quan s\'acaba el temps, s\'acaba la roda; i la de pràctica no toca les estadístiques');
diu(!enviats.some(x => x.url.includes('abecedari')), 'ni s\'apunta a cap taula');

// ---------- 5b. la difícil d'avui ----------
const dd = await p.evaluate(() => {
  const mal = [], vist = {}, normals = new Set(ORDRE.flatMap(L => POOLS[L].map(q => pla(q.resp))));
  for (const L of ORDRE) for (const q of POOLS_D[L]) {
    const n = pla(q.resp);
    if (L === 'Ç' ? !q.resp.includes('ç') : !n.includes(pla(L))) mal.push('sense la lletra: ' + L + ' ' + q.resp);
    if (vist[n]) mal.push('repetida: ' + q.resp);
    vist[n] = L;
    if (normals.has(n) && n !== 'arc') mal.push('ja és a la normal: ' + q.resp);
    // el joc diu quantes lletres te: una altra resposta nomes si en te les mateixes
    if (q.alts.some(a => pla(a).length !== n.length)) mal.push('amb una altra resposta de més o menys lletres: ' + q.resp);
    const mots = q.def.toLowerCase().split(/[^a-zà-úçïü·]+/).map(pla);
    if (mots.some(m => m === n || (n.length >= 5 && m.startsWith(n.slice(0, 5))))) mal.push('la definició la conté: ' + q.resp);
    if (q.def.length < 8 || q.def.length > 140) mal.push('definició mal feta: ' + q.resp);
  }
  let repeteix = 0;
  for (const L of ORDRE) { const vistes = new Set(), des = TANDES_D[TANDES_D.length - 1][0]; for (let n = des; n < des + POOLS_D[L].length; n++) { const r = POOLS_D[L][indexDif(L, n)].resp; if (vistes.has(r)) repeteix++; vistes.add(r); } }
  const a = rodaDificil(4).map(q => q.resp).join();
  return { mal, mides: ORDRE.map(L => POOLS_D[L].length), total: ORDRE.reduce((n, L) => n + POOLS_D[L].length, 0), repeteix,
    igual: a === rodaDificil(4).map(q => q.resp).join() && a !== rodaDificil(5).map(q => q.resp).join(), numero: numeroDif(diaAvui()),
    lletres: lletresDe({ resp: 'fal·lera' }) === 7 && lletresDe({ resp: 'jaç' }) === 3 };
});
diu(Math.min(...dd.mides) >= 13 && !dd.mal.length, `la difícil té les seves definicions (${dd.total}, de ${Math.min(...dd.mides)} a ${Math.max(...dd.mides)} per lletra), cap de la roda normal, cap repetida i cap amb la resposta a dins` + (dd.mal.length ? ': ' + dd.mal.slice(0, 5).join(' | ') : ''));
diu(dd.igual && dd.repeteix === 0 && dd.numero >= 1, `la difícil del dia és igual per a tothom, l'endemà és una altra i no repeteix paraules (avui la #${dd.numero})`);
diu(dd.lletres, 'les lletres es compten com toca: FAL·LERA en té 7 i JAÇ, 3');
await p.click('#b-dif');
await p.waitForTimeout(200);
e = await p.evaluate(() => ({ mode, state, temps: R.temps, txt: document.getElementById('msg').textContent }));
diu(e.mode === 'dificil' && e.state === 'inici' && e.temps === 600 && /10 minuts/.test(e.txt) && /a estones/.test(e.txt), 'des del final de la roda, ◆ LA DIFÍCIL D\'AVUI explica com va: 10 minuts a estones');
await p.tap('#b-comenca');
e = await p.evaluate(() => ({ def: document.getElementById('def').textContent, n: lletresDe(R.lletres[0]), compte: document.getElementById('compte').textContent }));
diu(e.def.endsWith('· ' + e.n + ' lletres') && e.compte.includes('0/' + e.n), `a cada definició diu quantes lletres té (${e.def})`);
await escriu('AB');
diu(await p.evaluate(() => document.getElementById('compte').textContent.includes('2/' + lletresDe(R.lletres[0]))), 'i mentre escrius, quantes en portes');
await p.tap('.k[data-t="⌫"]'); await p.tap('.k[data-t="⌫"]');
await escriu(await p.evaluate(() => pla(R.lletres[0].resp).toUpperCase()));
await p.tap('#respon');
await p.waitForTimeout(100);
diu(await p.evaluate(() => R.estat[0] === 1 && R.cur === 1), 'encertant, la A es posa verda');
await p.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP', key: 'p', bubbles: true })));
diu(await p.evaluate(() => paused && /tornar-hi/.test(document.getElementById('def').textContent)), 'a la pausa diu que es desa sola i que hi pots tornar més tard');
await p.evaluate(() => { R.temps = 321; desaDia(); });
await p.reload(); await p.waitForTimeout(600); await netejaEntrada();
e = await p.evaluate(() => ({ mode, state, temps: Math.round(R.temps), estat: R.estat[0], txt: document.getElementById('msg').textContent }));
diu(e.mode === 'dificil' && e.state === 'inici' && e.temps === 321 && e.estat === 1 && /5:21/.test(e.txt) && /CONTINUA/.test(e.txt),
  'tancant i tornant a entrar, s\'obre directament la difícil a mig fer, amb el rellotge on era');
await p.tap('#b-comenca');
enviats.length = 0;
await p.evaluate(() => { for (let i = 1; i < 25; i++) R.estat[i] = 1; R.estat[24] = 0; R.cur = 24; R.escrit = R.lletres[24].resp; });
await p.tap('#respon');
await p.waitForTimeout(900);
for (let i = 0; i < 30 && !await p.$('#rec-ok'); i++) await p.waitForTimeout(100);
if (await p.$('#rec-ok')) await p.click('#rec-ok');
await p.waitForTimeout(600);
e = await p.evaluate(() => ({ punts: punts(), segons: Math.ceil(R.temps), txt: document.getElementById('msg').textContent, stats, statsD, tx: textCompartir() }));
diu(e.punts === 2500 + e.segons && /DIFÍCIL PERFECTA/.test(e.txt) && /LA DIFÍCIL D'AVUI/.test(e.txt) && /difícil #/.test(e.tx), `acabant-la: 25 encerts × 100 + ${e.segons} segons = ${e.punts} punts`);
diu(enviats.length === 1 && enviats[0].url.includes('abecedari_dificil_dia/' + dia) && enviats[0].punts === e.punts,
  'va a la seva taula del dia, i no a la de la roda ni als encerts de sempre (' + enviats.map(x => x.url.split('/records/')[1]).join(', ') + ')');
diu(e.statsD.jugades === 1 && e.statsD.encerts === 25 && e.stats.jugades === 1 && e.stats.encerts === 24, 'les estadístiques de la difícil van a part');
await p.reload(); await p.waitForTimeout(1200); await netejaEntrada();
e = await p.evaluate(() => ({ mode, state, dif: !!document.getElementById('b-dif') && /com et va anar/.test(document.getElementById('b-dif').textContent) }));
diu(e.mode === 'dia' && e.state === 'fi' && e.dif, 'feta la difícil, en tornar a entrar s\'obre la roda normal, i la difícil es pot tornar a mirar');
await p.click('#b-dif'); await p.waitForTimeout(400);
diu(await p.evaluate(() => mode === 'dificil' && state === 'fi' && R.fi), 'però no es pot tornar a fer');

// ---------- 6. que hi càpiga tot ----------
for (const [w, h] of [[320, 568], [360, 640], [390, 844]]) {
  await p.setViewportSize({ width: w, height: h });
  await p.evaluate(() => { obrePractica(); });
  await p.waitForTimeout(250);
  const r = await p.evaluate(() => {
    const dins = el => { const c = el.getBoundingClientRect(); return c.left >= -1 && c.right <= innerWidth + 1 && c.top >= -1 && c.bottom <= innerHeight + 1; };
    const hud = document.getElementById('hud').getBoundingClientRect(), roda = [...document.querySelectorAll('.ll')].map(d => d.getBoundingClientRect());
    const def = document.getElementById('def').getBoundingClientRect();
    return { tecles: [...document.querySelectorAll('.k, #controls button')].every(dins), petita: Math.min(...[...document.querySelectorAll('.k')].map(k => k.getBoundingClientRect().width)),
      roda: roda.every(c => c.top >= hud.bottom - 2 && c.bottom <= def.top + 2 && c.left >= 0 && c.right <= innerWidth), mida: Math.round(document.getElementById('roda').getBoundingClientRect().width),
      ajuda: dins(document.querySelector('small')) };
  });
  diu(r.tecles && r.roda && r.ajuda && r.petita >= 24, `a ${w}×${h} hi cap tot: la roda de ${r.mida} px, el teclat (tecles de ${Math.round(r.petita)} px) i els botons` + (r.tecles && r.roda && r.ajuda ? '' : ' ' + JSON.stringify(r)));
  // a la difícil, amb la definició més llarga i el compte de lletres
  const d = await p.evaluate(() => {
    mode = 'dificil'; R = nova(rodaDificil(1), TEMPS_DIF); R.comencada = true; state = 'joc';
    let llarga = 0; ORDRE.forEach((L, i) => { if (R.lletres[i].def.length > R.lletres[llarga].def.length) llarga = i; });
    const q = ORDRE.flatMap(L => POOLS_D[L].map(x => ({ L, ...x }))).reduce((a, x) => x.def.length > a.def.length ? x : a);
    R.lletres[0] = q; R.cur = 0; pinta();
    const df = document.getElementById('def'), c = df.getBoundingClientRect(), t = document.getElementById('teclat').getBoundingClientRect();
    return { cap: df.scrollHeight <= df.clientHeight + 1 && c.bottom <= t.top + 1, def: q.resp };
  });
  diu(d.cap, `a ${w}×${h}, a la difícil la definició més llarga (${d.def}) i les lletres hi caben`);
}

// ---------- 7. tornar-la a fer des d'un altre mòbil ----------
// El Worker recorda qui ja ha jugat la del dia i, si hi tornes amb les mateixes
// inicials, respon que no compta. S'hi envia sempre, encara que no entris als 10.
{
  const c2 = await b.newContext({ viewport: { width: 390, height: 844 } });
  const posts = [];
  let plena = true;
  await c2.route('**/jocs-records*/**', r => {
    const q = r.request();
    if (q.method() === 'POST') { posts.push(JSON.parse(q.postData())); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ top: [{ n: 'TST', p: 2000, t: 1 }], posicio: 0, repetida: true }) }); }
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify(plena ? Array.from({ length: 10 }, (_, i) => ({ n: 'AAA', p: 2700 - i, t: i })) : []) });
  });
  const p2 = await c2.newPage();
  p2.on('pageerror', e => errors.push(String(e)));
  await p2.goto(URL_JOC);
  await p2.evaluate(() => localStorage.setItem('jugador', 'TST'));
  const fora = await p2.evaluate(() => Records.fiPartida('abecedari_dia/' + diaAvui(), 900));
  diu(posts.length === 1 && posts[0].nom === 'TST' && /Només compta la primera/.test(fora.html),
    'a la del dia s\'hi envia sempre, i si ja hi havies jugat des d\'un altre lloc, diu que només compta la primera');
  plena = false;
  // (un altre mòbil: aquest no té apuntat que ja l'ha enviada)
  await p2.evaluate(() => localStorage.removeItem('jocs-enviades'));
  const dins = p2.evaluate(() => Records.fiPartida('abecedari_dia/' + diaAvui(), 2500));
  for (let i = 0; i < 30 && !await p2.$('#rec-ok'); i++) await p2.waitForTimeout(100);
  await p2.click('#rec-ok');
  const r2 = await dins;
  diu(r2.posicio === 0 && /Només compta la primera/.test(r2.html), 'també quan la segona seria un rècord dels 10 millors');
  await c2.close();
}

// la partida que acabes de fer surt en groc, i nomes ella: amb dues partides
// iguals (CRE 101 i CRE 101, al Boles) sortien totes dues en groc
diu(await p.evaluate(() => {
  const llista = [{ n: 'OBE', p: 112 }, { n: 'CRE', p: 101 }, { n: 'CRE', p: 101 }, { n: 'OBE', p: 88 }];
  const files = Records.taulaHTML(llista, { n: 'CRE', p: 101, posicio: 3 }).split('<tr').slice(1);
  return files.filter(f => f.includes('#ff0')).length === 1 && files[2].includes('#ff0');
}), 'a la taula, només surt en groc la fila de la partida que acabes de fer');
diu(!errors.length, 'cap error de JavaScript' + (errors.length ? ': ' + errors.join(' | ') : ''));
await b.close();
console.log(malament ? `\n${malament} coses malament` : '\nTot bé');
process.exit(malament ? 1 : 0);
