import worker from '../worker/records.js';
import { fesCopia } from './copia-records.mjs';
import { perEscriure } from './restaura-records.mjs';
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

// Les proves de la lliga de sempre fan servir el dia d'avui. Del 30 de
// novembre al 27 de desembre del 2026 hi ha el concurs de Nadal i la lliga
// descansa: si es passen aquells dies, es fan com si fos el 24 de novembre
// (el concurs es prova a part, més avall, posant el rellotge a cada dia).
const ARA = Date.now;
{ const d = new Date(Date.now()).toISOString().slice(0, 10);
  if (d >= '2026-11-30' && d <= '2026-12-27') { const des = Date.parse('2026-11-24T12:00:00Z') - ARA(); Date.now = () => ARA() + des; } }
const RELLOTGE = Date.now;

// KV de mentida, per provar sense desplegar res
const store = new Map(), meta = new Map();
let escriptures = 0;
const env = { ESPERA_RECLAMA: 30, MEMORIA: 0, RECORDS: {
  get: async k => (store.has(k) ? store.get(k) : null),
  getWithMetadata: async k => (store.has(k) ? { value: store.get(k), metadata: meta.get(k) || null } : { value: null, metadata: null }),
  put: async (k, v, o) => { escriptures++; store.set(k, v); if (o && o.metadata) meta.set(k, o.metadata); else meta.delete(k); },
  delete: async k => { store.delete(k); meta.delete(k); },
  // com el de debò: de 2 en 2 aquí, perquè es provi el cursor
  list: async ({ prefix = '', cursor } = {}) => {
    const totes = [...store.keys()].filter(k => k.startsWith(prefix)).sort();
    const i = cursor ? Number(cursor) : 0, tros = totes.slice(i, i + 2);
    const fi = i + 2 >= totes.length;
    return { keys: tros.map(name => ({ name, metadata: meta.get(name) })), list_complete: fi, cursor: fi ? undefined : String(i + 2) };
  },
}};
const call = async (method, path, body) => {
  const r = await worker.fetch(new Request('https://x.dev' + path, {
    method, headers: body ? {'Content-Type':'application/json'} : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env);
  let data = null;
  try { data = await r.json(); } catch {}
  return { status: r.status, data, cors: r.headers.get('Access-Control-Allow-Origin') };
};
let malament = 0;
const ok = (c, msg) => { if (!c) malament++; console.log(`${c ? '✓' : '✗'} ${msg}`); };

// 1. llista buida al principi
let r = await call('GET', '/records/tetris');
ok(r.status === 200 && Array.isArray(r.data) && r.data.length === 0, 'joc nou: llista buida');

// 2. enviar una puntuacio
r = await call('POST', '/records/tetris', { nom: 'CRE', punts: 4200 });
ok(r.status === 200 && r.data.top[0].n === 'CRE' && r.data.top[0].p === 4200 && r.data.posicio === 1,
   'primera puntuacio: entra al numero 1');

// 3. ordena de mes a menys
await call('POST', '/records/tetris', { nom: 'ABC', punts: 9000 });
await call('POST', '/records/tetris', { nom: 'XYZ', punts: 100 });
r = await call('GET', '/records/tetris');
ok(r.data.map(x => x.p).join() === '9000,4200,100', 'ordenades de mes a menys');

// 4. nomes es guarden les 10 millors
for (let i = 0; i < 20; i++) await call('POST', '/records/tetris', { nom: 'B' + i, punts: 1000 + i });
r = await call('GET', '/records/tetris');
ok(r.data.length === 10, 'nomes en guarda 10');
ok(r.data.every((x, i, a) => i === 0 || a[i-1].p >= x.p), 'segueixen ordenades');

// 5. una puntuacio dolenta no entra i ho diu
r = await call('POST', '/records/tetris', { nom: 'ZZZ', punts: 5 });
ok(r.data.posicio === 0 && !r.data.top.some(x => x.n === 'ZZZ'), 'puntuacio fluixa: no entra (posicio 0)');

// 6. validacions
r = await call('POST', '/records/tetris', { nom: 'AAA', punts: 99999999 });
ok(r.status === 400, 'rebutja punts per sobre del maxim del joc');
r = await call('POST', '/records/breakout', { nom: 'AAA', punts: 900 });
ok(r.status === 400, 'Breakout: rebutja mes de 896, que es el maxim real');
r = await call('POST', '/records/breakout', { nom: 'AAA', punts: 896 });
ok(r.status === 200, 'Breakout: accepta exactament 896');
r = await call('POST', '/records/tetris', { nom: 'AAA', punts: -5 });
ok(r.status === 400, 'rebutja punts negatius');
r = await call('POST', '/records/tetris', { nom: 'AAA', punts: 'molts' });
ok(r.status === 400, 'rebutja punts que no son un numero');
r = await call('POST', '/records/inventat', { nom: 'AAA', punts: 10 });
ok(r.status === 404, 'rebutja un joc que no existeix');
r = await call('POST', '/records/tetris', undefined);
ok(r.status === 400, 'rebutja un cos buit');

// 7. neteja del nom
await call('POST', '/records/pong', { nom: '  cr€!e-xtra  ', punts: 50 });
r = await call('GET', '/records/pong');
ok(r.data[0].n === 'CRE', 'el nom es neteja i es retalla a tres lletres: ' + r.data[0].n);
await call('POST', '/records/pong', { nom: '', punts: 40 });
r = await call('GET', '/records/pong');
ok(r.data.some(x => x.n === 'AAA'), 'sense nom, hi posa AAA');

// 8. tots els jocs de cop
// no hi posem un numero a pel: cada joc nou el canviaria
const fitxerWorker = new URL('../worker/records.js', import.meta.url);
const quantsJocs = (await import('fs')).readFileSync(fitxerWorker,'utf8')
  .match(/const JOCS = \{([\s\S]*?)\}/)[1].split('\n').filter(l => /^\s*\w+:/.test(l)).length;
r = await call('GET', '/records');
ok(r.status === 200 && Object.keys(r.data).length === quantsJocs && r.data.tetris.length === 10,
   `GET /records retorna els ${quantsJocs} jocs`);

// 9. CORS i metodes
r = await call('OPTIONS', '/records/tetris');
ok(r.status === 204, 'respon al preflight OPTIONS');
ok(r.cors === '*', 'envia la capcalera de CORS');
r = await call('DELETE', '/records/tetris');
ok(r.status === 405, 'rebutja metodes que no toquen');

// 10. si el valor guardat es corromp, no peta
store.set('joc:galaxian', 'aixo no es json');
r = await call('GET', '/records/galaxian');
ok(r.status === 200 && Array.isArray(r.data), 'aguanta un valor corromput al KV');


// ===== 11. TELEGRAM =====
// Un Telegram de mentida que apunta tot el que se li envia. Res no surt a
// internet.
const enviats = [];
let telegramFalla = false;
globalThis.fetch = async (u, opts) => {
  const metode = String(u).split('/').pop();
  enviats.push({ url: String(u), metode, cos: opts && opts.body ? JSON.parse(opts.body) : null });
  if (telegramFalla) throw new Error('sense xarxa');
  if (metode === 'getMe') return new Response(JSON.stringify({ ok: true, result: { username: 'JocsBot' } }));
  return new Response(JSON.stringify({ ok: true, result: true }));
};
const TOKEN = '123456:clau-de-prova';
const envTg = { RECORDS: env.RECORDS, TELEGRAM_TOKEN: TOKEN, ESPERA_RECLAMA: 30, MEMORIA: 0 };
const crida = async (e, method, path, body, capcaleres = {}) => {
  const r = await worker.fetch(new Request('https://jocs-records.x.dev' + path, {
    method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...capcaleres },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), e);
  const text = await r.text();
  let data = null; try { data = JSON.parse(text); } catch {}
  return { status: r.status, data, text };
};
const missatges = () => enviats.filter(x => x.metode === 'sendMessage');
// els jocs ja anunciats: tots, que l'avís dels jocs nous (es prova a part,
// al final) no es fiqui pel mig de les altres proves
const fsTots = await import('fs');
const totsHtml = fsTots.readdirSync(new URL('..', import.meta.url)).filter(f => f.endsWith('.html'));
store.set('telegram:jocs-anunciats', JSON.stringify(totsHtml));

// sense clau no s'envia res, i tot va com abans
r = await crida(env, 'POST', '/records/ram', { nom: 'ZZZ', punts: 10 });
ok(r.status === 200 && enviats.length === 0, 'sense la clau de Telegram, un rècord no envia res a ningú');
store.delete('joc:ram');

r = await crida(env, 'GET', '/telegram/activa');
ok(r.status === 200 && /Falta la clau/.test(r.text), 'activar sense clau: diu que falta la clau, en una pàgina que es llegeix');

// activar
r = await crida(envTg, 'GET', '/telegram/activa');
const hook = enviats.find(x => x.metode === 'setWebhook');
ok(r.status === 200 && /@JocsBot/.test(r.text), 'activar: la pàgina diu que el bot @JocsBot ja està connectat');
ok(hook && hook.cos.url === 'https://jocs-records.x.dev/telegram' && hook.cos.secret_token,
   'activar: diu a Telegram on ha d\'enviar els missatges, amb contrasenya');
const menu = enviats.find(x => x.metode === 'setChatMenuButton');
ok(menu && menu.cos.menu_button.type === 'web_app' && menu.cos.menu_button.web_app.url === 'https://oscarbellosido.github.io/Jocs/',
   'activar: posa el botó «Jocs» que obre la web dins de Telegram');
ok(enviats.some(x => x.metode === 'setMyCommands'), 'activar: registra la llista d\'ordres');
ok(!enviats.some(x => JSON.stringify(x.cos || '').includes(TOKEN)), 'la clau no viatja dins de cap missatge');
const SECRET = hook.cos.secret_token;

// només Telegram pot parlar amb el Worker
const msg = (text, chat = -1001) => ({ update_id: 1, message: { message_id: 1, text, chat: { id: chat, type: 'supergroup' } } });
r = await crida(envTg, 'POST', '/telegram', msg('/aqui'));
ok(r.status === 403 && !store.has('telegram:xat'), 'un missatge sense la contrasenya de Telegram: fora');
r = await crida(envTg, 'POST', '/telegram', msg('/aqui'), { 'X-Telegram-Bot-Api-Secret-Token': 'inventada' });
ok(r.status === 403 && !store.has('telegram:xat'), 'amb una contrasenya inventada: fora');

const tg = (text, chat) => crida(envTg, 'POST', '/telegram', msg(text, chat), { 'X-Telegram-Bot-Api-Secret-Token': SECRET });

// /aqui
enviats.length = 0;
r = await tg('/aqui@JocsBot');
ok(r.status === 200 && store.get('telegram:xat') === '-1001', '/aqui al grup: a partir d\'ara avisa en aquell grup');
ok(missatges().length === 1 && missatges()[0].cos.chat_id === -1001, '/aqui: respon al grup que d\'acord');

// els avisos
enviats.length = 0;
await crida(envTg, 'POST', '/records/ram', { nom: 'CAR', punts: 4320 });
let m = missatges()[0];
ok(m && m.cos.chat_id === '-1001' && /Primer rècord al Ram/.test(m.cos.text) && /CAR/.test(m.cos.text) && /4\.320/.test(m.cos.text),
   'primer rècord d\'un joc: «' + (m ? m.cos.text.replace(/<[^>]+>/g, '') : '—') + '»');
ok(m && m.cos.reply_markup.inline_keyboard[0][0].url === 'https://oscarbellosido.github.io/Jocs/ram.html',
   'l\'avís porta el botó per anar a jugar a aquell joc');

enviats.length = 0;
await crida(envTg, 'POST', '/records/ram', { nom: 'MAR', punts: 5100 });
m = missatges()[0];
ok(m && /MAR.*5\.100.*passa davant de.*CAR.*4\.320/.test(m.cos.text),
   'algú passa davant: «' + (m ? m.cos.text.replace(/<[^>]+>/g, '') : '—') + '»');

// a la Rotllana el numero son nivells, i el missatge ho ha de dir
enviats.length = 0;
await crida(envTg, 'POST', '/records/rotllana', { nom: 'CAR', punts: 12 });
await crida(envTg, 'POST', '/records/rotllana', { nom: 'MAR', punts: 37 });
m = missatges()[1];
ok(m && /MAR.*37 nivells.*a la Rotllana.*passa davant de.*CAR.*12 nivells/.test(m.cos.text),
   'a la Rotllana diu nivells: «' + (m ? m.cos.text.replace(/<[^>]+>/g, '') : '—') + '»');
enviats.length = 0;
await crida(envTg, 'POST', '/records/rotllana', { nom: 'MAR', punts: 38 });
ok(missatges().length === 0, 'a la Rotllana, passar un nivell més quan ja manes no avisa ningú');

enviats.length = 0;
await crida(envTg, 'POST', '/records/ram', { nom: 'MAR', punts: 6000 });
m = missatges()[0];
ok(m && /MAR.*millora el seu rècord.*6\.000.*abans 5\.100/.test(m.cos.text),
   'es millora a si mateix: «' + (m ? m.cos.text.replace(/<[^>]+>/g, '') : '—') + '»');

enviats.length = 0;
await crida(envTg, 'POST', '/records/ram', { nom: 'JOA', punts: 5500 });
ok(missatges().length === 0, 'un segon lloc no avisa: només el número 1, que si no seria massa');

enviats.length = 0;
await crida(envTg, 'POST', '/records/track_field', { nom: 'CAR', punts: 80000 });
m = missatges()[0];
ok(m && /a l'Atletisme/.test(m.cos.text) && !/Track/.test(m.cos.text), "el bot diu els noms nous dels clàssics, sense les marques (a l'Atletisme)");

// si Telegram falla, el rècord es desa igualment
telegramFalla = true;
r = await crida(envTg, 'POST', '/records/ram', { nom: 'ERR', punts: 7000 });
telegramFalla = false;
ok(r.status === 200 && r.data.posicio === 1 && JSON.parse(store.get('joc:ram'))[0].n === 'ERR',
   'si Telegram no respon, el rècord es desa igualment i el joc no se n\'assabenta');

// /records
enviats.length = 0;
await tg('/records ram');
m = missatges()[0];
ok(m && /El Ram/.test(m.cos.text) && /1\.\s+ERR\s+7\.000/.test(m.cos.text) && /MAR\s+6\.000/.test(m.cos.text),
   '/records ram: respon amb la taula');
enviats.length = 0;
await tg('/records@JocsBot lunar');
ok(missatges()[0] && /L'Allunatge/.test(missatges()[0].cos.text), "/records lunar: encara troba l'Allunatge pel nom de sempre (lunar_lander)");
enviats.length = 0;
await tg('/records blocs');
ok(missatges()[0] && /Els Blocs/.test(missatges()[0].cos.text), "/records blocs troba Els Blocs, sense haver de dir l'article");
enviats.length = 0;
await tg('/records síndria');
ok(missatges()[0] && /Síndria/.test(missatges()[0].cos.text), '/records síndria: amb accent també');
enviats.length = 0;
await tg('/records patata');
ok(missatges()[0] && /No sé quin joc/.test(missatges()[0].cos.text), '/records d\'un joc que no existeix: ho diu');
enviats.length = 0;
await tg('/records');
ok(missatges()[0] && /Qui mana/.test(missatges()[0].cos.text) && /El Ram: <b>ERR<\/b> 7\.000/.test(missatges()[0].cos.text),
   '/records sol: qui mana a cada joc');

// el que no és una ordre, ni es contesta
enviats.length = 0;
r = await tg('hola a tothom');
ok(r.status === 200 && enviats.length === 0, 'el que s\'escriu al grup que no és una ordre, el bot ni ho mira');

// /prou
enviats.length = 0;
await tg('/prou', -2002);
ok(store.get('telegram:xat') === '-1001' && /no estava avisant/.test(missatges()[0].cos.text),
   '/prou des d\'un altre xat: no toca res');
await tg('/prou');
ok(!store.has('telegram:xat'), '/prou al grup: deixa d\'avisar');
enviats.length = 0;
await crida(envTg, 'POST', '/records/ram', { nom: 'NOU', punts: 9000 });
ok(missatges().length === 0, 'després de /prou, un rècord ja no avisa');

// la partida del dia de La Impremta: una taula per a cada dia
{
  const avui = new Date(Date.now()).toISOString().slice(0, 10);
  const fa = d => new Date(Date.now() - d * 86400e3).toISOString().slice(0, 10);
  let r = await call('GET', '/records/impremta_dia/' + avui);
  ok(r.status === 200 && Array.isArray(r.data) && !r.data.length, 'partida del dia: la taula d\'avui comença buida');
  r = await call('POST', '/records/impremta_dia/' + avui, { nom: 'CRE', punts: 5400 });
  ok(r.status === 200 && r.data.posicio === 1, 'partida del dia: s\'hi apunta qui juga avui');
  r = await call('GET', '/records/impremta_dia/' + fa(1));
  ok(r.status === 200 && !r.data.length, 'partida del dia: la d\'ahir és una altra taula');
  r = await call('POST', '/records/impremta_dia/' + fa(5), { nom: 'TRA', punts: 99 });
  ok(r.status === 400, 'partida del dia: a la d\'un dia passat ja no s\'hi pot apuntar ningú');
  r = await call('GET', '/records/impremta_dia/ahir');
  ok(r.status === 400, 'partida del dia: un dia mal escrit es rebutja');
  r = await call('GET', '/records');
  ok(r.status === 200 && !Object.keys(r.data).some(k => k.includes('dia')), 'les partides del dia no surten a la llista de tots els jocs');
}

// La Gofra: la taula de les estrelles acumulades te cadascu una sola vegada
{
  await call('POST', '/records/gofra', { nom: 'CRE', punts: 12 });
  await call('POST', '/records/gofra', { nom: 'TRA', punts: 9 });
  await call('POST', '/records/gofra', { nom: 'CRE', punts: 15 });
  let r = await call('GET', '/records/gofra');
  ok(r.data.length === 2 && r.data[0].n === 'CRE' && r.data[0].p === 15,
     'la Gofra: cadascú surt una sola vegada a la taula, amb les estrelles que té ara');
  await call('POST', '/records/gofra', { nom: 'CRE', punts: 3 });
  r = await call('GET', '/records/gofra');
  ok(r.data[0].p === 15, 'la Gofra: una puntuació més baixa no li treu la que tenia');
  await call('POST', '/records/rotllana', { nom: 'CRE', punts: 5 });
  await call('POST', '/records/rotllana', { nom: 'CRE', punts: 6 });
  r = await call('GET', '/records/rotllana');
  ok(r.data.filter(e => e.n === 'CRE').length === 1 && r.data.find(e => e.n === 'CRE').p === 6, 'la Rotllana: cadascú hi surt una sola vegada, amb el nivell més alt');
  const avui = new Date(Date.now()).toISOString().slice(0, 10);
  r = await call('POST', '/records/gofra_dia/' + avui, { nom: 'CRE', punts: 4 });
  ok(r.status === 200 && r.data.posicio === 1, 'la Gofra: la gofra del dia té la seva taula');
  r = await call('POST', '/records/gofra_dia/' + avui, { nom: 'CRE', punts: 6 });
  ok(r.status === 400, 'la Gofra: més de 5 estrelles en un dia no pot ser');
  r = await call('POST', '/records/abecedari_dia/' + avui, { nom: 'CRE', punts: 2134 });
  ok(r.status === 200 && r.data.posicio === 1, "l'Abecedari: la roda del dia té la seva taula");
  r = await call('POST', '/records/abecedari_dia/' + avui, { nom: 'CRE', punts: 2741 });
  ok(r.status === 400, "l'Abecedari: més de 25 encerts i 240 segons no pot ser");
  r = await call('POST', '/records/abecedari_dificil_dia/' + avui, { nom: 'CRE', punts: 3100 });
  ok(r.status === 200 && r.data.posicio === 1, "l'Abecedari: la difícil del dia té la seva taula, fins a 25 encerts i 600 segons");
  r = await call('POST', '/records/abecedari_dificil_dia/' + avui, { nom: 'MAR', punts: 3101 });
  ok(r.status === 400, "l'Abecedari: a la difícil, més de 3.100 no pot ser");
  r = await call('POST', '/records/colles_dia/' + avui, { nom: 'CRE', punts: 600 });
  ok(r.status === 200 && r.data.posicio === 1, 'Les Quatre Colles: la del dia té la seva taula, fins a 600');
  r = await call('POST', '/records/colles_dia/' + avui, { nom: 'MAR', punts: 601 });
  ok(r.status === 400, 'Les Quatre Colles: més de 600 en un dia no pot ser');
  // fer 0 (la Gofra sense acabar, cap colla...) també és haver-hi jugat
  r = await call('POST', '/records/gofra_dia/' + avui, { nom: 'ZER', punts: 0 });
  ok(r.status === 200 && r.data.jugat && r.data.posicio === 0 && !r.data.top.some(e => e.n === 'ZER') && JSON.parse(store.get('jugat:gofra_dia:' + avui)).n.includes('ZER'),
     'una partida del dia amb 0 no entra a la taula, però queda apuntat que hi has jugat (per a la lliga)');
  r = await call('POST', '/records/gofra_dia/' + avui, { nom: 'ZER', punts: 5 });
  ok(r.status === 200 && r.data.repetida && !r.data.top.some(e => e.n === 'ZER'), 'i compta com la primera: tornar-la a fer amb més punts ja és repetida');
  r = await call('POST', '/records/gofra_dia/' + avui, { nom: 'ZER', punts: -1 });
  ok(r.status === 400, 'els punts negatius, en canvi, no');
  await call('POST', '/records/colles', { nom: 'MAR', punts: 4 });
  await call('POST', '/records/colles', { nom: 'MAR', punts: 7 });
  r = await call('GET', '/records/colles');
  ok(r.data.length === 1 && r.data[0].p === 7, 'Les Quatre Colles: a les colles de sempre cadascú hi surt una vegada');
  r = await call('POST', '/records/trencaclosques_dia/' + avui, { nom: 'CRE', punts: 3600 - 192 });
  ok(r.status === 200 && r.data.posicio === 1, 'El Trencaclosques: el del dia té la seva taula');
  r = await call('POST', '/records/trencaclosques_dia/' + avui, { nom: 'MAR', punts: 3600 });
  ok(r.status === 400, 'El Trencaclosques: fer-lo en zero segons no pot ser');
  r = await call('POST', '/records/botifarra_dia/' + avui, { nom: 'CRE', punts: 120 });
  ok(r.status === 200 && r.data.posicio === 1, 'La Botifarra: la partida del dia té la seva taula');
  r = await call('POST', '/records/botifarra_dia/' + avui, { nom: 'MAR', punts: 4609 });
  ok(r.status === 400, 'La Botifarra: més de 4.608 en 8 mans no pot ser');
  await call('POST', '/records/botifarra', { nom: 'MAR', punts: 2 });
  await call('POST', '/records/botifarra', { nom: 'MAR', punts: 3 });
  r = await call('GET', '/records/botifarra');
  ok(r.data.length === 1 && r.data[0].p === 3, 'La Botifarra: a les partides guanyades cadascú hi surt una vegada');
  r = await call('POST', '/records/poble_dia/' + avui, { nom: 'CRE', punts: 800 });
  ok(r.status === 200 && r.data.posicio === 1, 'El Poble del Dia: el del dia té la seva taula');
  r = await call('POST', '/records/poble_dia/' + avui, { nom: 'MAR', punts: 1001 });
  ok(r.status === 400, 'El Poble del Dia: més de 1.000 (al primer intent) no pot ser');
  await call('POST', '/records/poble', { nom: 'MAR', punts: 5 });
  await call('POST', '/records/poble', { nom: 'MAR', punts: 6 });
  r = await call('GET', '/records/poble');
  ok(r.data.length === 1 && r.data[0].p === 6, 'El Poble del Dia: als pobles endevinats cadascú hi surt una vegada');
  await call('POST', '/records/abecedari', { nom: 'MAR', punts: 21 });
  await call('POST', '/records/abecedari', { nom: 'MAR', punts: 44 });
  r = await call('GET', '/records/abecedari');
  ok(r.data.length === 1 && r.data[0].p === 44, "l'Abecedari: als encerts de sempre cadascú hi surt una vegada");
  // a les partides del dia, només la primera de cada inicials (des d'un altre mòbil també)
  r = await call('POST', '/records/abecedari_dia/' + avui, { nom: 'CRE', punts: 2600 });
  ok(r.status === 200 && r.data.repetida && r.data.posicio === 0 && r.data.top.find(e => e.n === 'CRE').p === 2134,
     'partida del dia: si les mateixes inicials hi tornen a jugar, no compta i es queda la primera');
  r = await call('POST', '/records/gofra_dia/' + avui, { nom: 'NOU', punts: 1 });
  ok(r.status === 200 && !r.data.repetida, 'partida del dia: unes altres inicials sí que hi entren');
  for (let i = 0; i < 11; i++) await call('POST', '/records/gofra_dia/' + avui, { nom: 'G' + String(i).padStart(2, '0'), punts: 5 });
  r = await call('GET', '/records/gofra_dia/' + avui);
  ok(!r.data.some(e => e.n === 'NOU'), 'partida del dia: qui ha quedat fora dels 10 millors...');
  r = await call('POST', '/records/gofra_dia/' + avui, { nom: 'NOU', punts: 5 });
  ok(r.data.repetida, '...tampoc no hi pot tornar a jugar per entrar-hi');
  // L'Estel dura tot el dia: els punts van pujant i es queda la millor de cada inicials
  await call('POST', '/records/estel_dia/' + avui, { nom: 'EST', punts: 12 });
  await call('POST', '/records/estel_dia/' + avui, { nom: 'ALT', punts: 30 });
  r = await call('POST', '/records/estel_dia/' + avui, { nom: 'EST', punts: 45 });
  const r2 = await call('POST', '/records/estel_dia/' + avui, { nom: 'EST', punts: 20 });
  const t3 = await call('GET', '/records/estel_dia/' + avui);
  ok(!r.data.repetida && r.data.posicio === 1 && !r2.data.repetida && t3.data.length === 2
     && t3.data[0].n === 'EST' && t3.data[0].p === 45 && t3.data[1].n === 'ALT',
     "L'Estel: els punts del dia es van actualitzant (12 → 45), i amb menys es queda la millor");
  r = await call('POST', '/records/estel_dia/' + avui, { nom: 'EST', punts: 3001 });
  ok(r.status === 400, "L'Estel: més de 3.000 no pot ser");
}

// el podi de la partida del dia d'ahir, al grup, una sola vegada
{
  const madrid = enrere => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date(Date.now() - enrere * 864e5));
  store.set('telegram:xat', '-1001');
  store.delete('telegram:anunciat:impremta_dia');
  store.delete('telegram:anunciat:gofra_dia');
  store.delete('telegram:anunciat:abecedari_dia');
  store.delete('telegram:anunciat:abecedari_dificil_dia');
  store.delete('telegram:anunciat:colles_dia');
  store.delete('telegram:anunciat:trencaclosques_dia');
  store.delete('telegram:anunciat:botifarra_dia');
  store.delete('telegram:anunciat:poble_dia');
  store.delete('telegram:anunciat:ahir');
  store.set('joc:botifarra_dia:' + madrid(1), JSON.stringify([{ n: 'JAU', p: 1234, t: 1 }]));
  store.set('joc:poble_dia:' + madrid(1), JSON.stringify([{ n: 'POB', p: 800, t: 1 }, { n: 'CRE', p: 320, t: 2 }]));
  store.set('joc:trencaclosques_dia:' + madrid(1), JSON.stringify([{ n: 'MAR', p: 3600 - 192, t: 1 }]));
  store.set('joc:colles_dia:' + madrid(1), JSON.stringify([{ n: 'OBE', p: 550, t: 1 }, { n: 'CRE', p: 200, t: 2 }]));
  store.set('joc:abecedari_dificil_dia:' + madrid(1), JSON.stringify([{ n: 'TRA', p: 2850, t: 1 }]));
  store.set('joc:impremta_dia:' + madrid(1), JSON.stringify([{ n: 'CRE', p: 5400, t: 1 }, { n: 'MAR', p: 3100, t: 2 }]));
  store.set('joc:gofra_dia:' + madrid(1), JSON.stringify([{ n: 'TRA', p: 5, t: 1 }, { n: 'CRE', p: 5, t: 2 }, { n: 'MAR', p: 3, t: 3 }]));
  store.set('joc:abecedari_dia:' + madrid(1), JSON.stringify([{ n: 'MAR', p: 2134, t: 1 }, { n: 'CRE', p: 1900, t: 2 }]));
  // (la lliga de la setmana passada, ja anunciada: aqui es proven els dies)
  const dia12 = d => new Date(d + 'T12:00:00Z'), mesDies = (d, n) => new Date(dia12(d).getTime() + n * 864e5).toISOString().slice(0, 10);
  const dilluns = mesDies(madrid(0), -((dia12(madrid(0)).getUTCDay() + 6) % 7)), passada = mesDies(dilluns, -7);
  store.set('telegram:anunciat:lliga', passada);
  enviats.length = 0;
  await crida(envTg, 'GET', '/records/tetris');
  const m = missatges();
  const imp = m.find(x => /Impremta/.test(x.cos.text)), gof = m.find(x => /Gofra/.test(x.cos.text));
  const abc = m.find(x => /Abecedari/.test(x.cos.text) && !/difícil/.test(x.cos.text)), dif = m.find(x => /Abecedari difícil/.test(x.cos.text));
  ok(abc && /guanyar <b>MAR<\/b>/.test(abc.cos.text) && /21 encerts \(2\.134 punts\)/.test(abc.cos.text) && /abecedari\.html/.test(JSON.stringify(abc.cos.reply_markup)),
     "i la de L'Abecedari, amb els encerts i els punts");
  ok(dif && /guanyar <b>TRA<\/b>/.test(dif.cos.text) && /25 encerts \(2\.850 punts\)/.test(dif.cos.text),
     "i la difícil de L'Abecedari: amb els segons que sobren, segueixen essent 25 encerts");
  const col = m.find(x => /Quatre Colles/.test(x.cos.text));
  ok(col && /guanyar <b>OBE<\/b>/.test(col.cos.text) && /les 4 colles i 1 error \(550 punts\)/.test(col.cos.text) && /colles\.html/.test(JSON.stringify(col.cos.reply_markup)),
     'i la de Les Quatre Colles, amb les colles i els errors');
  const tre = m.find(x => /Trencaclosques/.test(x.cos.text));
  ok(tre && /guanyar <b>MAR<\/b>/.test(tre.cos.text) && /un temps de 3:12/.test(tre.cos.text), 'i la del Trencaclosques, amb el temps i no amb punts');
  const bot = m.find(x => /Botifarra/.test(x.cos.text));
  ok(bot && /guanyar <b>JAU<\/b>/.test(bot.cos.text) && /1\.234 punts en 8 mans/.test(bot.cos.text) && /botifarra\.html/.test(JSON.stringify(bot.cos.reply_markup)),
     'i la de La Botifarra, amb els punts de les 8 mans');
  const pob = m.find(x => /Poble del Dia/.test(x.cos.text));
  ok(pob && /d'ahir al Poble del Dia la va guanyar <b>POB<\/b>/.test(pob.cos.text) && /el poble al 3r intent/.test(pob.cos.text) && /✗ 80 km/.test(pob.cos.text) && /poble\.html/.test(JSON.stringify(pob.cos.reply_markup)),
     'i la del Poble del Dia, amb a quin intent el va endevinar (i «al Poble», no «a El Poble»)');
  ok(m.length === 8 && imp && /CRE/.test(imp.cos.text) && /5\.400/.test(imp.cos.text) && /MAR/.test(imp.cos.text),
     'cada matí, el primer que obre un joc fa que el bot avisi qui va guanyar la partida del dia d\'ahir de La Impremta');
  ok(gof && /empat: la van guanyar <b>TRA<\/b> i <b>CRE<\/b>, tots amb ★★★★★/.test(gof.cos.text) && /🥇 <b>TRA<\/b>[^\n]*\n🥇 <b>CRE<\/b>[^\n]*\n🥉 <b>MAR<\/b>/.test(gof.cos.text) && /gofra\.html/.test(JSON.stringify(gof.cos.reply_markup)),
     'i la de La Gofra: els dos que empaten a 5 estrelles la guanyen tots dos (dues medalles d\'or, i el següent, bronze)');
  enviats.length = 0;
  await crida(envTg, 'GET', '/records/ram');
  ok(missatges().length === 0, 'i només un cop: la segona vegada ja no avisa');
  // la portada fa tres peticions de cop en obrir-se: el grup rebia cada
  // missatge tres vegades
  for (const k of [...store.keys()]) if (k.startsWith('telegram:anunciat:') && k !== 'telegram:anunciat:lliga') store.delete(k);
  enviats.length = 0;
  // el KV de debò triga uns mil·lisegons a respondre: així les tres llegeixen abans que cap escrigui
  const lent = f => async (...a) => { await new Promise(r => setTimeout(r, 4)); return f(...a); };
  const envLent = { ...envTg, RECORDS: Object.fromEntries(Object.entries(env.RECORDS).map(([k, f]) => [k, lent(f)])) };
  await Promise.all([crida(envLent, 'GET', '/lliga'), crida(envLent, 'GET', '/records'), crida(envLent, 'POST', '/visita', { a: 'aparell77', j: 'index' })]);
  const quants = missatges().filter(x => /Impremta/.test(x.cos.text)).length;
  ok(quants === 1 && missatges().length === 8, `tres peticions alhora només avisen una vegada (${quants} de La Impremta, ${missatges().length} en total)`);
  for (const k of [...store.keys()]) if (k.startsWith('visita:')) { store.delete(k); meta.delete(k); }
  store.set('joc:impremta_dia:' + madrid(0), JSON.stringify([{ n: 'TRA', p: 900, t: 1 }]));
  store.set('joc:gofra_dia:' + madrid(0), JSON.stringify([{ n: 'BOB', p: 4, t: 1 }]));
  enviats.length = 0;
  await crida(envTg, 'POST', '/telegram', msg('/avui'), { 'X-Telegram-Bot-Api-Secret-Token': SECRET });
  const t = (missatges()[0] || { cos: {} }).cos.text || '';
  ok(/TRA/.test(t) && /BOB/.test(t) && /★★★★☆/.test(t), '/avui ensenya com van les dues partides del dia d\'avui');

  // la lliga de la setmana: 10 al primer de cada partida del dia, 8 al segon...
  // i 1 per haver-hi jugat sense entrar als 10 millors
  const netejaDies = () => { for (const k of [...store.keys()]) if (/^(joc|jugat):\w+_dia:/.test(k)) store.delete(k); };
  netejaDies();
  store.set('joc:impremta_dia:' + madrid(0), JSON.stringify([{ n: 'TRA', p: 900, t: 1 }]));
  store.set('joc:gofra_dia:' + madrid(0), JSON.stringify([{ n: 'BOB', p: 4, t: 1 }]));
  store.set('joc:colles_dia:' + madrid(0), JSON.stringify([{ n: 'BOB', p: 500, t: 1 }, { n: 'TRA', p: 300, t: 2 }]));
  store.set('jugat:colles_dia:' + madrid(0), JSON.stringify(['BOB', 'TRA', 'ZZZ']));
  r = await crida(envTg, 'GET', '/lliga');
  const pl = n => (r.data.classificacio.find(e => e.n === n) || {}).p;
  ok(r.status === 200 && r.data.setmana === dilluns && pl('BOB') === 20 && pl('TRA') === 18 && pl('ZZZ') === 1 && r.data.classificacio[0].n === 'BOB',
     `la lliga de la setmana: BOB ${pl('BOB')} (dos primers), TRA ${pl('TRA')} (un primer i un segon), ZZZ ${pl('ZZZ')} (hi ha jugat)`);
  ok(r.data.avui.gofra_dia && r.data.avui.gofra_dia.n === 'BOB' && r.data.avui.colles_dia.n === 'BOB' && r.data.avui.trencaclosques_dia === null,
     'i diu qui guanya avui cada partida del dia (per a la portada)');
  // els empats comparteixen la posició: tres a 5 estrelles s'emporten 10
  // punts cadascun, i el següent és el quart (5)
  netejaDies();
  store.set('joc:gofra_dia:' + madrid(0), JSON.stringify([{ n: 'AAA', p: 5, t: 1 }, { n: 'BBB', p: 5, t: 2 }, { n: 'CCC', p: 5, t: 3 }, { n: 'DDD', p: 4, t: 4 }]));
  r = await crida(envTg, 'GET', '/lliga');
  {
    const e = n => r.data.classificacio.find(x => x.n === n) || {};
    ok(['AAA', 'BBB', 'CCC'].every(n => e(n).p === 10 && e(n).primers === 1) && e('DDD').p === 5,
       `els empats comparteixen la posició: AAA, BBB i CCC ${e('AAA').p}, ${e('BBB').p} i ${e('CCC').p} (tots primers), DDD ${e('DDD').p} (quart)`);
    ok(r.data.avui.gofra_dia.n === 'AAA' && r.data.avui.gofra_dia.e === 2, 'i a la portada, qui guanya avui diu quants més hi ha empatats (AAA +2)');
    const dc = (await crida(envTg, 'GET', '/lliga/detall?nom=CCC')).data, dd = (await crida(envTg, 'GET', '/lliga/detall?nom=DDD')).data;
    ok(r.data.detall && dc.mode === 'lliga' && dc.total === 10 && dc.dies[0].jocs[0].pos === 1 && dc.dies[0].jocs[0].res === '★★★★★' && dd.total === 5 && dd.dies[0].jocs[0].pos === 4,
       `el detall dels punts de la lliga: CCC, empatat a dalt, 1r i ${dc.total} punts; DDD, 4t i ${dd.total}`);
    ok((await crida(envTg, 'GET', '/lliga/detall')).status === 400, 'el detall sense inicials diu que no');
  }
  // la taula del dia no talla cap empat: dotze a 5 estrelles hi són tots dotze
  netejaDies();
  {
    const noms = ['NAA', 'NBB', 'NCC', 'NDD', 'NEE', 'NFF', 'NGG', 'NHH', 'NII', 'NJJ', 'NKK', 'NLL'];
    let darrer;
    for (const n of noms) darrer = await crida(envTg, 'POST', '/records/gofra_dia/' + madrid(0), { nom: n, punts: 5 });
    const pitjor = await crida(envTg, 'POST', '/records/gofra_dia/' + madrid(0), { nom: 'NMM', punts: 4 });
    ok(darrer.data.posicio === 1 && darrer.data.top.length === 12 && pitjor.data.posicio === 0 && pitjor.data.top.length === 12,
       `la taula del dia guarda tots els empatats amb el desè (${darrer.data.top.length} a 5 estrelles, el dotzè és ${darrer.data.posicio}r; el de 4, fora)`);
    r = await crida(envTg, 'GET', '/lliga');
    const e = n => r.data.classificacio.find(x => x.n === n) || {};
    ok(e('NLL').p === 10 && e('NMM').p === 1, `i a la lliga, el dotzè empatat té 10 punts (${e('NLL').p}) i el de 4 estrelles, el d'haver-hi jugat (${e('NMM').p})`);
  }
  netejaDies();
  store.set('joc:impremta_dia:' + madrid(0), JSON.stringify([{ n: 'TRA', p: 900, t: 1 }]));
  store.set('joc:gofra_dia:' + madrid(0), JSON.stringify([{ n: 'BOB', p: 4, t: 1 }]));
  store.set('joc:colles_dia:' + madrid(0), JSON.stringify([{ n: 'BOB', p: 500, t: 1 }, { n: 'TRA', p: 300, t: 2 }]));
  store.set('jugat:colles_dia:' + madrid(0), JSON.stringify(['BOB', 'TRA', 'ZZZ']));
  // les que no surten a ELS JOCS D'AVUI no compten per a la lliga
  store.set('joc:botifarra_dia:' + madrid(0), JSON.stringify([{ n: 'FOR', p: 300, t: 1 }]));
  store.set('joc:caixa_dia:' + madrid(0), JSON.stringify([{ n: 'FOR', p: 900, t: 1 }]));
  store.set('jugat:conquesta_dia:' + madrid(0), JSON.stringify(['FOR']));
  {
    const r2 = await crida(envTg, 'GET', '/lliga');
    const l = r2.data.classificacio.find(e => e.n === 'FOR'), bob = r2.data.classificacio.find(e => e.n === 'BOB');
    ok(!l && bob && bob.p === 20, 'la Botifarra, La Conquesta i La Caixa Forta no compten per a la lliga (només les d\'ELS JOCS D\'AVUI)');
    const codiW = (await import('fs')).readFileSync(new URL('../worker/records.js', import.meta.url), 'utf8');
    const codiP = (await import('fs')).readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    // la llista de sempre i, des del dilluns 28 de desembre, els dos jocs nous (a la portada, també amb data)
    const delWorker = JSON.parse(codiW.match(/const LLIGA = (\[[^\]]+\])/)[1].replace(/'/g, '"'))
      .concat(JSON.parse(codiW.match(/const LLIGA_NOUS = \{ des: '2026-12-28', jocs: (\[[^\]]+\]) \}/)[1].replace(/'/g, '"'))).sort().join(',');
    ok(/const LLIGA_NOUS=\{des:'2026-12-28',jocs:\['lletres_dia','encreuats_dia','paraula_dia','xifres_dia'\]\}/.test(codiP), 'la portada i el Worker posen els jocs nous a la lliga el mateix dia');
    const avui = codiP.slice(codiP.indexOf('const JOCS=['), codiP.indexOf("const ul=document.getElementById('avui-llista')"));
    const dePortada = [...new Set([...avui.matchAll(/\['(\w+_dia)'/g)].map(m => m[1]))].sort().join(',');
    ok(delWorker === dePortada, `les partides que compten són les mateixes que surten a ELS JOCS D'AVUI (${delWorker.split(',').length})`);
  }
  {
    const f = async n => ((await crida(envTg, 'GET', '/lliga?nom=' + n)).data.fets || []).sort().join(',');
    const bob = await f('BOB'), zzz = await f('zzz'), cap = await f('NIN'), sense = r.data.fets;
    ok(bob === 'colles_dia,gofra_dia' && zzz === 'colles_dia' && cap === '' && sense === undefined,
       `amb les inicials, diu quines partides d'avui ja han fet, des d'on sigui (BOB: ${bob}; ZZZ: ${zzz}; NIN: ${cap || 'cap'})`);
  }
  enviats.length = 0;
  await crida(envTg, 'POST', '/telegram', msg('/lliga'), { 'X-Telegram-Bot-Api-Secret-Token': SECRET });
  const tl = (missatges()[0] || { cos: {} }).cos.text || '';
  ok(/lliga de la setmana/.test(tl) && /1\.\s+BOB\s+20 punts/.test(tl), '/lliga ensenya la classificació de la setmana');
  // dilluns, el bot anuncia qui va guanyar la setmana passada, un sol cop
  store.delete('telegram:anunciat:lliga');
  netejaDies();
  // (al palmarès, GUA ja havia guanyat la setmana d'abans)
  store.set('lliga:palmares', JSON.stringify([{ s: mesDies(passada, -7), podi: [{ n: 'GUA', p: 30 }, { n: 'SEG', p: 20 }, { n: 'TRA', p: 10 }] }]));
  store.set('joc:colles_dia:' + mesDies(passada, 2), JSON.stringify([{ n: 'GUA', p: 600, t: 1 }, { n: 'SEG', p: 300, t: 2 }]));
  store.set('joc:gofra_dia:' + mesDies(passada, 4), JSON.stringify([{ n: 'GUA', p: 5, t: 1 }]));
  enviats.length = 0;
  await crida(envTg, 'GET', '/records/tetris');
  const al = missatges().find(x => /lliga de la setmana/.test(x.cos.text));
  ok(al && /guanya <b>GUA<\/b> amb 20 punts/.test(al.cos.text) && /2 partides del dia guanyades/.test(al.cos.text) && /SEG/.test(al.cos.text),
     'cada dilluns, el bot anuncia qui va guanyar la lliga de la setmana passada, amb el podi');
  enviats.length = 0;
  await crida(envTg, 'GET', '/records/tetris');
  ok(!missatges().some(x => /lliga/.test(x.cos.text)), 'i només un cop');
  // les medalles de sempre
  ok(/És la seva copa número 2/.test(al.cos.text), "i, si ja n'havia guanyat alguna, diu quantes copes porta");
  let pal = JSON.parse(store.get('lliga:palmares'));
  ok(pal.length === 2 && pal[1].s === passada && pal[1].podi.map(e => e.n + e.p).join() === 'GUA20,SEG8',
     'el dilluns, el podi de la setmana passada queda apuntat per sempre al palmarès');
  r = await crida(envTg, 'GET', '/lliga');
  const med = n => r.data.palmares.find(t => t.n === n) || {};
  ok(r.data.palmares[0].n === 'GUA' && med('GUA').copes === 2 && med('SEG').plates === 2 && med('TRA').bronzes === 1,
     'i /lliga torna el palmarès de cadascú: GUA 2 copes, SEG 2 plates, TRA 1 bronze');
  enviats.length = 0;
  await crida(envTg, 'POST', '/telegram', msg('/lliga'), { 'X-Telegram-Bot-Api-Secret-Token': SECRET });
  const tm = (missatges()[0] || { cos: {} }).cos.text || '';
  ok(/medalles de sempre/.test(tm) && /GUA\s+🏆2/.test(tm) && /SEG\s+🥈2/.test(tm), '/lliga al grup també ensenya les medalles de sempre');
  // sense bot també s'apunten, una setmana per petició, i mai dues vegades
  store.set('lliga:palmares', JSON.stringify([{ s: mesDies(passada, -14), podi: [] }, { s: mesDies(passada, -14), podi: [] }]));
  await call('GET', '/records/tetris');
  pal = JSON.parse(store.get('lliga:palmares'));
  ok(pal.length === 2 && pal[1].s === mesDies(passada, -7), 'sense el bot també es tanca la setmana, i si en falta més d\'una, de una en una');
  await call('GET', '/records/tetris');
  await call('GET', '/records/tetris');
  pal = JSON.parse(store.get('lliga:palmares'));
  ok(pal.length === 3 && pal[2].s === passada && pal[2].podi[0].n === 'GUA', 'i quan ja és al dia, ja no n\'hi afegeix cap més');
  store.delete('telegram:xat');
}

// ===== ELS JOCS NOUS =====
{
  const nous = () => missatges().filter(x => /🆕/.test(x.cos.text));
  store.set('telegram:xat', '-1001');
  store.delete('telegram:jocs-anunciats');
  enviats.length = 0;
  await crida(envTg, 'GET', '/records/tetris');
  let m = nous()[0];
  ok(nous().length === 1 && /jocs nous/.test(m.cos.text) && /La Sopa de Lletres/.test(m.cos.text) && /El Tresor dels Templers/.test(m.cos.text)
     && m.cos.reply_markup.inline_keyboard.length === 2 && m.cos.reply_markup.inline_keyboard.some(b => /tresor\.html$/.test(b[0].url)),
     'la primera vegada, el bot anuncia els dos jocs que encara no havia anunciat, amb un botó per a cada un');
  ok(!/Els Blocs|Comecocos/.test(m.cos.text), 'i no anuncia els de sempre');
  enviats.length = 0;
  await crida(envTg, 'GET', '/records/tetris');
  ok(nous().length === 0, 'la visita següent ja no torna a avisar');
  const ll = JSON.parse(store.get('telegram:jocs-anunciats'));
  store.set('telegram:jocs-anunciats', JSON.stringify(ll.filter(f => f !== 'tresor.html')));
  store.delete('telegram:xat');
  enviats.length = 0;
  await crida(envTg, 'GET', '/records/tetris');
  ok(nous().length === 0 && !JSON.parse(store.get('telegram:jocs-anunciats')).includes('tresor.html'), 'sense grup no avisa ningú, i el joc nou s\'espera');
  store.set('telegram:xat', '-1001');
  await crida(envTg, 'GET', '/records/tetris');
  m = nous()[0];
  ok(nous().length === 1 && /Hi ha un <b>joc nou<\/b>/.test(m.cos.text) && /El Tresor dels Templers/.test(m.cos.text), 'quan hi ha grup, anuncia el joc nou: «Hi ha un joc nou a la col·lecció»');
  ok(!/concurs de Nadal/.test(m.cos.text), 'fora del concurs de Nadal, no en diu res');
  // durant el concurs de Nadal, un joc nou que no hi compta ho diu (l'usuari
  // ho va demanar amb La Paraula Amagada); un que sí que hi compta, no
  const anunciaDurant = async fitxer => {
    const ll2 = JSON.parse(store.get('telegram:jocs-anunciats'));
    store.set('telegram:jocs-anunciats', JSON.stringify(ll2.filter(f => f !== fitxer)));
    enviats.length = 0;
    Date.now = () => Date.parse('2026-12-10T11:00:00Z');
    await crida(envTg, 'GET', '/records/tetris');
    Date.now = RELLOTGE;
    return nous()[0];
  };
  m = await anunciaDurant('paraula.html');
  ok(m && /La Paraula Amagada/.test(m.cos.text) && /No entra al concurs de Nadal/.test(m.cos.text), 'durant el concurs, el joc nou diu que no entra al concurs de Nadal');
  m = await anunciaDurant('estel.html');
  ok(m && /L'Estel/.test(m.cos.text) && !/concurs de Nadal/.test(m.cos.text), 'i un joc que sí que hi compta no ho diu');
  enviats.length = 0;
  store.delete('telegram:jocs-anunciats');
  await crida(env, 'GET', '/records/tetris');
  ok(enviats.length === 0, 'sense la clau del bot, no s\'envia res');
  store.delete('telegram:xat');
}

// QUANTA GENT HI JUGA: cada aparell, un cop al dia per joc; /visites ho compta
{
  const dia = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date(Date.now() - d * 864e5));
  let r = await crida(env, 'POST', '/visita', { a: 'aparell01', j: 'tetris' });
  ok(r.status === 200 && JSON.stringify(meta.get('visita:' + dia(0) + ':aparell01')) === '{"j":["tetris"]}', 'una visita queda apuntada al dia d\'avui, amb el joc');
  const abans = escriptures;
  await crida(env, 'POST', '/visita', { a: 'aparell01', j: 'tetris' });
  ok(escriptures === abans, 'el mateix aparell al mateix joc el mateix dia no torna a escriure res');
  await crida(env, 'POST', '/visita', { a: 'aparell01', j: 'sopa' });
  ok(JSON.stringify(meta.get('visita:' + dia(0) + ':aparell01').j) === '["tetris","sopa"]' && escriptures === abans + 1, 'un altre joc s\'afegeix a la mateixa clau (una escriptura)');
  // el records.js nou n'envia uns quants de cop: una sola escriptura, i els que no existeixen es llencen
  const abans2 = escriptures;
  r = await crida(env, 'POST', '/visita', { a: 'aparell09', j: 'sopa', js: ['index', 'gofra', 'sopa', 'noexisteix'] });
  ok(r.status === 200 && escriptures === abans2 + 1 && JSON.stringify(meta.get('visita:' + dia(0) + ':aparell09')) === '{"j":["sopa","index","gofra"]}',
     'uns quants jocs de cop són una sola escriptura (' + JSON.stringify(meta.get('visita:' + dia(0) + ':aparell09')) + ')');
  store.delete('visita:' + dia(0) + ':aparell09'); meta.delete('visita:' + dia(0) + ':aparell09');   // que no compti als números de sota
  r = await crida(env, 'POST', '/visita', { a: 'aparell01', j: 'nosequè' });
  const r2 = await crida(env, 'POST', '/visita', { a: 'x', j: 'tetris' });
  const r3 = await crida(env, 'POST', '/visita', { a: 'aparell01', j: 'index' });
  ok(r.status === 400 && r2.status === 400 && r3.status === 200, 'un joc que no existeix o un aparell estrany es rebutgen; la portada (index) compta');
  for (const [a, j] of [['aparell02', 'tetris'], ['aparell03', 'gofra'], ['aparell04', 'tetris']]) await crida(env, 'POST', '/visita', { a, j });
  // d'ahir i de fa 3 dies, posats a mà
  store.set('visita:' + dia(1) + ':aparell01', ''); meta.set('visita:' + dia(1) + ':aparell01', { j: ['gofra'] });
  store.set('visita:' + dia(3) + ':aparell09', ''); meta.set('visita:' + dia(3) + ':aparell09', { j: ['tetris'] });
  store.set('visita:' + dia(9) + ':aparell08', ''); meta.set('visita:' + dia(9) + ':aparell08', { j: ['tetris'] });
  store.set('telegram:xat', '-1001'); store.set('telegram:jocs-anunciats', JSON.stringify(totsHtml)); enviats.length = 0;
  await tg('/visites@JocsBot');
  const t = (missatges().find(m => /Quanta gent/.test(m.cos.text)) || { cos: {} }).cos.text || '';
  ok(/Avui: <b>4 persones<\/b>/.test(t) && /Ahir: 1 persona\b/.test(t) && /últims 7 dies: <b>5 persones diferents/.test(t),
    '/visites diu quanta gent avui (4), ahir (1) i en 7 dies (5), sense comptar la de fa 9 dies');
  ok(/1\.\s+Els Blocs\s+4/.test(t) && /Gofra\s+2/.test(t) && /Sopa de Lletres\s+1/.test(t) && !/index/.test(t), '/visites diu els més jugats per quanta gent hi ha entrat, i la portada no hi surt');
  store.delete('telegram:xat');
  for (const k of [...store.keys()]) if (k.startsWith('visita:')) { store.delete(k); meta.delete(k); }
}

// ===== EL CONCURS DE NADAL =====
{
  const posa = dia => { Date.now = () => Date.parse(dia + 'T11:00:00Z'); };
  const net = () => { for (const k of [...store.keys()]) if (/^(joc|jugat):\w+_dia:|^nadal:|^telegram:anunciat:|^lliga:/.test(k)) store.delete(k); };
  const posaTaula = (joc, dia, noms) => store.set('joc:' + joc + ':' + dia, JSON.stringify(noms.map((n, i) => ({ n, p: 100 - i, t: i }))));
  const nadals = () => missatges().filter(x => /🎄/.test(x.cos.text));
  const tg = async t => { enviats.length = 0; await crida(envTg, 'POST', '/telegram', msg(t), { 'X-Telegram-Bot-Api-Secret-Token': SECRET });
    return (missatges()[0] || { cos: {} }).cos.text || ''; };
  net();
  store.set('telegram:xat', '-1001');
  store.set('lliga:palmares', JSON.stringify([{ s: '2026-11-23', podi: [{ n: 'GUA', p: 30 }] }]));

  // el dilluns 30 de novembre: la setmana no té lliga, i demà comença el concurs
  posa('2026-11-30');
  r = await crida(envTg, 'GET', '/lliga');
  ok(r.data.mode === 'previ' && r.data.classificacio.length === 0 && 'poble_dia' in r.data.avui && Object.keys(r.data.avui).length === 10,
     'el dilluns 30 de novembre no hi ha lliga: la portada diu que demà comença el concurs de Nadal (i la llista té els 10 jocs)');

  // durant el concurs: només els sis jocs, sumats de l'1 al dia d'avui
  posaTaula('gofra_dia', '2026-12-01', ['BOB', 'ANA']);
  posaTaula('poble_dia', '2026-12-01', ['ANA']);              // no és del concurs
  posaTaula('estel_dia', '2026-12-02', ['ANA', 'BOB']);
  store.set('jugat:sopa_dia:2026-12-02', JSON.stringify(['ZZZ']));
  posaTaula('colles_dia', '2026-12-10', ['BOB', 'ANA', 'CAR']);
  posa('2026-12-10');
  r = await crida(envTg, 'GET', '/lliga?nom=CAR');
  const pt = n => (r.data.classificacio.find(e => e.n === n) || {}).p;
  ok(r.data.mode === 'nadal' && r.data.nadal.dia === 10 && r.data.nadal.dies === 24 && pt('BOB') === 28 && pt('ANA') === 26 && pt('CAR') === 6 && pt('ZZZ') === 1,
     `del 1 al 24 de desembre, la classificació és la del concurs de Nadal (dia ${r.data.nadal.dia}): BOB ${pt('BOB')}, ANA ${pt('ANA')}, CAR ${pt('CAR')}, ZZZ ${pt('ZZZ')}; el Poble del Dia no hi compta`);
  ok(Object.keys(r.data.avui).sort().join() === 'abecedari_dia,colles_dia,estel_dia,gofra_dia,penjat_dia,sopa_dia' && r.data.fets.join() === 'colles_dia',
     'i a la llista d\'avui només hi ha els sis jocs del concurs');
  const cau = JSON.parse(store.get('nadal:2026:suma') || '{}');
  posaTaula('penjat_dia', '2026-12-09', ['ZZZ']);             // una d'ahir, enviada tard
  r = await crida(envTg, 'GET', '/lliga');
  ok(cau.fins === '2026-12-07' && pt('ZZZ') === 11 && pt('BOB') === 28,
     'els dies que ja no poden canviar es desen sumats (fins al 7), i els tres últims es tornen a llegir (una d\'ahir enviada tard compta)');
  // el detall de cadascú (la portada, tocant un nom) quadra amb la classificació
  {
    let quadra = true;
    for (const e of r.data.classificacio) if ((await crida(envTg, 'GET', '/lliga/detall?nom=' + e.n)).data.total !== e.p) quadra = false;
    const bob = (await crida(envTg, 'GET', '/lliga/detall?nom=BOB')).data, z = (await crida(envTg, 'GET', '/lliga/detall?nom=zzz')).data;
    ok(r.data.detall && quadra && bob.mode === 'nadal' && bob.dies.map(d => d.dia.slice(8) + ':' + d.jocs.map(f => f.joc + '/' + f.pos + '/' + f.p).join()).join(' ') ===
       "01:La Gofra/1/10 02:L'Estel/2/8 10:Les Quatre Colles/1/10",
       `el detall del concurs de cadascú quadra amb la classificació, dia per dia i joc per joc (BOB: ${bob.dies.map(d => d.dia.slice(8) + ' ' + d.p).join(', ')})`);
    ok(z.nom === 'ZZZ' && z.total === 11 && z.dies[0].jocs[0].joc === 'La Sopa de Lletres' && z.dies[0].jocs[0].pos === 0 && z.dies[0].jocs[0].p === 1,
       'qui hi ha jugat sense entrar a la taula hi surt amb el punt d\'haver-hi jugat');
  }
  let t = await tg('/nadal');
  ok(/concurs de Nadal<\/b> \(dia 10 de 24\)/.test(t) && /1\.\s+BOB\s+28 punts/.test(t), '/nadal al grup diu com va el concurs');
  t = await tg('/lliga');
  ok(/concurs de Nadal/.test(t) && !/lliga de la setmana<\/b>/.test(t), 'i /lliga, mentre dura, també ensenya el concurs');

  // les setmanes del concurs no tenen lliga: ni medalles ni anunci del dilluns
  posa('2026-12-07');
  enviats.length = 0;
  await crida(envTg, 'GET', '/records/tetris');
  let pal = JSON.parse(store.get('lliga:palmares'));
  ok(pal.length === 2 && pal[1].s === '2026-11-30' && pal[1].pausa && !pal[1].podi.length && !missatges().some(x => /lliga de la setmana/.test(x.cos.text)),
     'la setmana del 30 de novembre es tanca sense podi, i el dilluns el bot no anuncia cap lliga');

  // el dia 25: el concurs es tanca, el bot anuncia qui l'ha guanyat (un sol cop) i la copa de Nadal va a les medalles
  posaTaula('abecedari_dia', '2026-12-24', ['BOB', 'ANA']);
  posa('2026-12-25');
  enviats.length = 0;
  await crida(envTg, 'GET', '/records/tetris');
  const fin = JSON.parse(store.get('nadal:2026:final') || '{}'), an = nadals()[0];
  ok(fin.top && fin.top[0].n === 'BOB' && fin.top[0].p === 38 && fin.top[1].n === 'ANA' && fin.top[1].p === 34,
     `el dia 25 el concurs es tanca per sempre: BOB ${fin.top && fin.top[0].p}, ANA ${fin.top && fin.top[1].p}`);
  ok(an && /concurs de Nadal<\/b> l'ha guanyat <b>BOB<\/b> amb 38 punts \(3 partides guanyades\)/.test(an.cos.text) && /🥈 <b>ANA<\/b>/.test(an.cos.text) && /dilluns 28/.test(an.cos.text),
     'i el bot anuncia al grup qui l\'ha guanyat, amb el podi');
  ok(an && /🥉 <b>ZZZ<\/b>/.test(an.cos.text) && /\n4\.\s+<b>CAR<\/b> 6 punts/.test(an.cos.text),
     'i, a sota del podi, la resta fins al desè (4. CAR)');
  const prev = missatges().filter(m => /Com serà la lliga de la setmana/.test(m.cos.text || ''));
  ok(prev.length === 1 && missatges().indexOf(prev[0]) > missatges().indexOf(an) && /14/.test(prev[0].cos.text) && /un sorteig en tria 5 que compten/.test(prev[0].cos.text) &&
     /El dilluns 28 compten: La Impremta, Les Lletres, La Paraula Amagada, El Poble del Dia, Els Nou Quadres\./.test(prev[0].cos.text),
     'i, just després, explica com serà la lliga que torna el dilluns 28 (14 jocs, el sorteig de 5, els punts i quins compten el dia 28)');
  enviats.length = 0;
  await crida(envTg, 'GET', '/records/tetris');
  ok(!nadals().length && !missatges().some(m => /Com serà la lliga/.test(m.cos.text || '')), 'i només un cop');
  posaTaula('gofra_dia', '2026-12-24', ['CAR']);              // enviada tard: el concurs ja és tancat
  r = await crida(envTg, 'GET', '/lliga');
  ok(r.data.mode === 'final' && r.data.classificacio[0].n === 'BOB' && !r.data.classificacio.some(e => e.n === 'CAR' && e.p > 6) && Object.keys(r.data.avui).length === 10 &&
     r.data.palmares[0].n === 'BOB' && r.data.palmares[0].nadals === 1,
     'del 25 al 27, la portada ensenya la classificació final (que ja no canvia), i BOB té la copa de Nadal, a davant de tot de les medalles');

  // el dilluns 28 torna la lliga de la setmana
  posa('2026-12-28');
  enviats.length = 0;
  for (let i = 0; i < 4; i++) await crida(envTg, 'GET', '/records/tetris');
  pal = JSON.parse(store.get('lliga:palmares'));
  r = await crida(envTg, 'GET', '/lliga');
  const tornen = missatges().filter(x => /Torna la lliga de la setmana/.test(x.cos.text));
  ok(!r.data.mode && r.data.setmana === '2026-12-28' && pal.length === 5 && pal.slice(1).every(e => e.pausa) && !missatges().some(x => /la guanya/.test(x.cos.text)),
     'el dilluns 28 torna la lliga de la setmana, i les quatre setmanes del concurs no tenen podi');
  ok(tornen.length === 1 && /Les Lletres<\/b>, <b>Els Mots Encreuats<\/b>, <b>La Paraula Amagada<\/b> i <b>El Xifres/.test(tornen[0].cos.text) && /Ara són 14 jocs/.test(tornen[0].cos.text) &&
     /un sorteig tria <b>5 jocs que compten/.test(tornen[0].cos.text) && /Avui compten per a la lliga/.test(tornen[0].cos.text) && tornen[0].cos.reply_markup.inline_keyboard.some(f => /lletres\.html$/.test(f[0].url)),
     'i el bot ho diu al grup una sola vegada: torna la lliga, amb quatre jocs més (ara 14), el sorteig de 5 i quins compten avui');
  // des del 28, Les Lletres i Els Mots Encreuats compten; abans, no
  posaTaula('lletres_dia', '2026-12-28', ['LLE']);
  posaTaula('encreuats_dia', '2026-12-28', ['ENC', 'LLE']);
  r = await crida(envTg, 'GET', '/lliga?nom=LLE');
  const p28 = n => (r.data.classificacio.find(e => e.n === n) || {}).p;
  ok(p28('LLE') === 10 && p28('ENC') === undefined && Object.keys(r.data.avui).length === 14 && 'xifres_dia' in r.data.avui && r.data.fets.sort().join() === 'encreuats_dia,lletres_dia',
     `des del dilluns 28, Les Lletres compta perquè aquell dia ha sortit al sorteig (LLE ${p28('LLE')}), i Els Mots Encreuats no (ENC ${p28('ENC')}); de tots 14 se sap qui guanya`);
  // i cada dia només compten 5 jocs, sortejats (el 28: impremta, lletres, paraula, poble i quadres)
  {
    const tots = ['gofra_dia', 'impremta_dia', 'paraula_dia', 'poble_dia', 'quadres_dia', 'sopa_dia', 'xifres_dia'];
    tots.forEach(j => posaTaula(j, '2026-12-28', ['PIL']));                      // 7 primers: només en compten 4 (gofra, sopa i xifres no)
    posaTaula('gofra_dia', '2026-12-29', ['PIL']); posaTaula('colles_dia', '2026-12-29', ['PIL']);   // l'endemà, la Gofra no compta i les Colles sí
    posa('2026-12-29');
    enviats.length = 0;
    r = await crida(envTg, 'GET', '/lliga?nom=PIL');
    const pil = r.data.classificacio.find(e => e.n === 'PIL');
    const det = (await crida(envTg, 'GET', '/lliga/detall?nom=PIL')).data;
    const d28 = det.dies.find(x => x.dia === '2026-12-28');
    const mati = missatges().filter(m => /^🎲 <b>Avui compten/.test(m.cos.text || ''));
    ok(r.data.compten.join() === 'colles_dia,penjat_dia,sopa_dia,trencaclosques_dia,xifres_dia' && pil.p === 50 && pil.primers === 5 && det.total === 50 &&
       d28.jocs.length === 4 && !d28.jocs.some(f => /Gofra|Sopa|Xifres/.test(f.joc)) && 'gofra_dia' in r.data.avui && Object.keys(r.data.avui).length === 14 && r.data.fets.includes('gofra_dia'),
       `cada dia només compten els 5 jocs sortejats: PIL en va guanyar 7 el dia 28 i n'hi compten 4, i 1 de 2 l'endemà (${pil.p}); a la portada, igualment, surt qui guanya els 14`);
    t = await tg('/lliga');
    ok(/Avui compten per a la lliga/.test(t) && /Les Quatre Colles/.test(t), 'i /lliga al grup diu quins compten avui');
    // cada matí, el bot diu quins compten (el 28 ja ho diu l'anunci de la lliga nova)
    ok(mati.length === 1 && mati[0].cos.reply_markup.inline_keyboard.length === 5 && /Les Quatre Colles/.test(mati[0].cos.text), 'cada matí el bot diu al grup quins 5 compten avui');
    enviats.length = 0;
    await crida(envTg, 'GET', '/records');
    ok(!missatges().some(m => /^🎲 <b>Avui compten/.test(m.cos.text || '')), 'i no ho repeteix');
    posa('2026-11-23');
    tots.forEach(j => posaTaula(j, '2026-11-23', ['ANT']));
    r = await crida(envTg, 'GET', '/lliga');
    ok(!r.data.compten && r.data.classificacio.find(e => e.n === 'ANT').p === 50, 'abans del 28 comptaven totes les de la llista');
    posa('2026-12-28');
  }
  // el sorteig de la portada és el mateix que el del Worker, i és equilibrat
  {
    const fs = await import('fs');
    const bloc = t => t.slice(t.indexOf('// ==SORTEIG=='), t.indexOf('// ==FI SORTEIG=='));
    const cw = fs.readFileSync(new URL('../worker/records.js', import.meta.url), 'utf8'), cp = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const L = JSON.parse(cw.match(/const LLIGA = (\[[^\]]+\])/)[1].replace(/'/g, '"')), N = { des: '2026-12-28', jocs: ['lletres_dia', 'encreuats_dia', 'paraula_dia', 'xifres_dia'] };
    const fw = new Function('LLIGA', 'LLIGA_NOUS', bloc(cw) + ';return sorteigDe')(L, N), fp = new Function('LLIGA', 'LLIGA_NOUS', bloc(cp) + ';return sorteigDe')(L.slice().reverse(), N);
    let iguals = true, seguits = 0, prev = '', mn = 9, mx = 0;
    for (let w = 0; w < 104; w++) {
      const c = {};
      for (let i = 0; i < 7; i++) {
        const d = new Date(Date.parse('2026-12-28T12:00:00Z') + (w * 7 + i) * 864e5).toISOString().slice(0, 10), a = fw(d), b = fp(d);
        if (a.join() !== b.join() || a.length !== 5 || new Set(a).size !== 5) iguals = false;
        if (a.join() === prev) seguits++;
        prev = a.join(); a.forEach(j => { c[j] = (c[j] || 0) + 1; });
      }
      const v = Object.values(c); mn = Math.min(mn, v.length < 14 ? 0 : Math.min(...v)); mx = Math.max(mx, ...v);
    }
    ok(iguals && !seguits && mn === 2 && mx === 3, `el sorteig de la portada és el mateix que el del Worker (2 anys), mai no surten els mateixos 5 dos dies seguits i cada joc hi surt de ${mn} a ${mx} cops a la setmana`);
  }
  posa('2026-11-23');
  posaTaula('lletres_dia', '2026-11-23', ['VEL']);
  r = await crida(envTg, 'GET', '/lliga');
  ok(!r.data.classificacio.some(e => e.n === 'VEL') && Object.keys(r.data.avui).length === 10, 'i abans del 28, no hi comptaven');
  posa('2026-12-28');
  t = await tg('/lliga');
  ok(/lliga (de la|d'aquesta) setmana/.test(t) && /BOB\s+🎄1/.test(t), 'i a les medalles de sempre hi surt la copa de Nadal 🎄');
  Date.now = RELLOTGE;
  net();
  store.delete('telegram:xat');
}

// ===== LES TRAMPES (/trampes) =====
{
  const posa = (dia, h = '10:00') => { Date.now = () => Date.parse(dia + 'T' + h + ':00Z'); };
  const net = () => { for (const k of [...store.keys()]) if (/^(joc|jugat|vigila):\w+_dia:|^telegram:vigilant$|^nadal:|^telegram:anunciat:|^lliga:/.test(k)) store.delete(k); };
  const priv = (text, chat) => ({ update_id: 1, message: { message_id: 1, text, chat: { id: chat, type: 'private' } } });
  const parla = async (text, chat, privat = true) => { enviats.length = 0;
    await crida(envTg, 'POST', '/telegram', privat ? priv(text, chat) : msg(text, chat), { 'X-Telegram-Bot-Api-Secret-Token': SECRET });
    return (missatges()[0] || { cos: {} }).cos.text || ''; };
  const juga = (joc, dia, cos, ip) => crida(envTg, 'POST', '/records/' + joc + '/' + dia, cos, ip ? { 'CF-Connecting-IP': ip } : {});
  net();
  posa('2026-12-10', '09:00');
  const D = '2026-12-10';
  // XYZ fa la Gofra per veure la solució, i després la fa ABC al mateix mòbil
  await juga('gofra_dia', D, { nom: 'XYZ', punts: 1, a: 'mobil0001', s: 300 }, '1.2.3.4');
  posa(D, '09:05');
  await juga('gofra_dia', D, { nom: 'ABC', punts: 5, a: 'mobil0001', s: 400 }, '1.2.3.4');
  // la mateixa wifi en poca estona, mòbils diferents
  await juga('colles_dia', D, { nom: 'QQQ', punts: 100, a: 'mobil0002', s: 200 }, '5.6.7.8');
  posa(D, '09:20');
  await juga('colles_dia', D, { nom: 'RRR', punts: 600, a: 'mobil0003', s: 500 }, '5.6.7.8');
  // la mateixa wifi però amb hores de diferència: normal
  await juga('penjat_dia', D, { nom: 'MMM', punts: 500, a: 'mobil0004', s: 90 }, '9.9.9.9');
  posa(D, '15:00');
  await juga('penjat_dia', D, { nom: 'NNN', punts: 600, a: 'mobil0005', s: 90 }, '9.9.9.9');
  // massa de pressa: l'Abecedari sencer en 50 s, i una sopa en 41 s
  await juga('abecedari_dia', D, { nom: 'LLL', punts: 2600, a: 'mobil0006', s: 50 }, '7.7.7.7');
  await juga('sopa_dia', D, { nom: 'SSS', punts: 3600 - 41, a: 'mobil0007', s: 600 }, '8.8.8.8');
  // i una partida bona i normal, que no ha de sortir
  await juga('sopa_dia', D, { nom: 'OKK', punts: 3600 - 300, a: 'mobil0008', s: 400 }, '6.6.6.6');
  // repetir les mateixes inicials no s'apunta dues vegades
  await juga('gofra_dia', D, { nom: 'ABC', punts: 5, a: 'mobil0009', s: 10 }, '4.4.4.4');
  // va amb qui hi ha jugat, a la mateixa clau: una escriptura per partida, no dues
  const v = JSON.parse(store.get('jugat:gofra_dia:' + D)).v;
  ok(v.length === 2 && v[1].n === 'ABC' && v[1].a === 'mobil0001' && v[1].s === 400 && /^[0-9a-f]{8}$/.test(v[1].c) && v[0].c === v[1].c,
     'cada partida del dia apunta el mòbil, els segons i un resum de la connexió (la repetida, no)');
  ok(!store.has('vigila:gofra_dia:' + D), 'i ja no gasta una segona escriptura en una clau a part');
  ok(!store.get('jugat:gofra_dia:' + D).includes('1.2.3.4'), 'de la connexió no es guarda l\'adreça, només un resum');
  // sense els camps nous (el records.js vell) també va
  r = await juga('gofra_dia', D, { nom: 'VEL', punts: 3 });
  ok(r.status === 200 && JSON.parse(store.get('jugat:gofra_dia:' + D)).v.at(-1).a === '', 'una partida sense mòbil ni segons (el records.js d\'abans) entra igual');
  // les adreces de tota la vida fan el mateix resum que abans, que les partides
  // d'avui enviades abans de canviar el Worker encara es puguin comparar
  { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('1.2.3.4|' + D + '|' + TOKEN));
    const abans = [...new Uint8Array(b)].slice(0, 4).map(x => x.toString(16).padStart(2, '0')).join('');
    ok(JSON.parse(store.get('jugat:gofra_dia:' + D)).v[0].c === abans, 'les adreces de tota la vida (IPv4) fan el mateix resum que abans'); }
  // les noves (IPv6): cada mòbil de casa en té una de diferent, i només la primera meitat és de la casa
  await juga('estel_dia', D, { nom: 'SEA', punts: 10, a: 'mobil0010', s: 100 }, '2a02:9130:abcd:12::1');
  await juga('estel_dia', D, { nom: 'SEB', punts: 12, a: 'mobil0011', s: 100 }, '2A02:9130:ABCD:0012:aaaa:bbbb:cccc:dddd');
  await juga('estel_dia', D, { nom: 'SEC', punts: 14, a: 'mobil0012', s: 100 }, '2a02:9130:abcd:13::1');
  // i una de tota la vida escrita a la nova és la mateixa que la de sempre (la de LLL)
  await juga('abecedari_dia', D, { nom: 'SED', punts: 900, a: 'mobil0013', s: 300 }, '::ffff:7.7.7.7');
  { const v = JSON.parse(store.get('jugat:estel_dia:' + D)).v;
    ok(v[0].c === v[1].c && v[0].c !== v[2].c, 'adreces noves: dos mòbils de la mateixa casa fan el mateix resum, i el de la casa del costat, no');
    ok(!store.get('jugat:estel_dia:' + D).includes('2a02') && !store.get('jugat:estel_dia:' + D).includes('abcd'), 'i tampoc no es guarda res de l\'adreça nova');
    const w = JSON.parse(store.get('jugat:abecedari_dia:' + D)).v;
    ok(w[0].n === 'LLL' && w[1].n === 'SED' && w[0].c === w[1].c, 'una de tota la vida escrita a la nova (::ffff:7.7.7.7) és la mateixa de sempre'); }

  // al grup no ho diu
  let t = await parla('/trampes', -1001, false);
  ok(/en privat/.test(t) && !/XYZ/.test(t) && !store.has('telegram:vigilant'), '/trampes al grup: no diu res, només que és en privat');
  // el primer que ho demana en privat es queda de vigilant
  t = await parla('/trampes', 777);
  ok(store.get('telegram:vigilant') === '777' && /només t'ho diré a tu/.test(t), '/trampes en privat: el primer que ho demana és qui ho veurà');
  ok(/📱 el mateix mòbil: <b>XYZ<\/b>.*<b>ABC<\/b>/.test(t), 'el mateix mòbil amb dues inicials: surt (' + (t.match(/📱.*/) || [''])[0] + ')');
  ok(/📶 la mateixa connexió en poca estona: <b>QQQ<\/b>.*<b>RRR<\/b>/.test(t), 'la mateixa connexió en menys d\'una hora: surt');
  ok(!/MMM|NNN/.test(t), 'la mateixa connexió amb hores de diferència: no surt');
  ok(/📶 la mateixa connexió en poca estona: <b>SEA<\/b>[^\n]*<b>SEB<\/b>/.test(t) && !/📶[^\n]*SEC/.test(t),
     'adreces noves: dos mòbils de la mateixa casa surten com la mateixa connexió, i el de la casa del costat, no');
  ok(/📶 la mateixa connexió en poca estona: <b>LLL<\/b>[^\n]*<b>SED<\/b>/.test(t), 'i la de tota la vida escrita a la nova, també');
  ok(/⚡ <b>LLL<\/b>.* en 50 s/.test(t) && /⚡ <b>SSS<\/b>: 0:41/.test(t), 'massa de pressa (l\'Abecedari en 50 s, la sopa en 0:41): surt');
  ok(!/OKK/.test(t) && !/⚡ <b>ABC/.test(t), 'les partides normals no surten');
  ok(/Són pistes, no proves/.test(t), 'diu que són pistes, no proves');
  t = await parla('/trampes', 888);
  ok(/només el pot veure|només ho pot veure/.test(t) && !/XYZ/.test(t), 'un altre que ho demana en privat: no veu res');
  // l'endemà, /trampes ahir
  posa('2026-12-11');
  t = await parla('/trampes', 777);
  ok(/No hi he vist res/.test(t), 'l\'endemà, el dia d\'avui encara és net');
  t = await parla('/trampes ahir', 777);
  ok(/d'ahir/.test(t) && /XYZ/.test(t), '/trampes ahir: les d\'ahir');
  ok(/\/trampes_ahir/.test(await parla('/trampes', 777)), "/trampes diu /trampes_ahir, tot junt, que a Telegram es pugui tocar sencer");
  t = await parla('/trampes_ahir', 777);
  ok(/d'ahir/.test(t) && /XYZ/.test(t), '/trampes_ahir: les d\'ahir');
  // els dies d'abans de juntar-ho tot a jugat: tenien el que cal per a les trampes a vigila: a part
  store.set('jugat:gofra_dia:2026-12-09', JSON.stringify(['OLA', 'OLB']));
  store.set('vigila:gofra_dia:2026-12-09', JSON.stringify([{ n: 'OLA', p: 5, t: 1, a: 'mobilvell1', c: '', s: 300 }, { n: 'OLB', p: 5, t: 2, a: 'mobilvell1', c: '', s: 300 }]));
  posa('2026-12-10');
  t = await parla('/trampes ahir', 777);
  ok(/📱 el mateix mòbil: <b>OLA<\/b>.*<b>OLB<\/b>/.test(t), 'i les dels dies d\'abans, guardades a part, encara surten');

  // ---- molts dies alhora: tot el concurs, la setmana, un dia i una persona ----
  const parlaTots = async (text, chat) => { enviats.length = 0;
    await crida(envTg, 'POST', '/telegram', priv(text, chat), { 'X-Telegram-Bot-Api-Secret-Token': SECRET });
    return missatges().map(m => m.cos.text || ''); };
  // un que ho fa tot molt de pressa i un que s'hi pensa, tres dies seguits
  for (const [i, dia] of ['2026-12-01', '2026-12-02', '2026-12-03'].entries())
    store.set('jugat:gofra_dia:' + dia, JSON.stringify({ n: ['RAP', 'LEN'], v: [
      { n: 'RAP', p: i ? 3 : 5, t: Date.parse(dia + 'T08:00:00Z'), a: 'mobilrap1', c: 'c' + i, s: 30 + 10 * i },
      { n: 'LEN', p: 4, t: Date.parse(dia + 'T20:00:00Z'), a: 'mobillen1', c: 'd' + i, s: 300 + 100 * i }] }));
  // ⚡ només si va molt més de pressa que de costum i que els altres aquell dia.
  // FAS sempre fa les Colles en 25 segons; GGG, en més d'un minut, i el dia 8
  // les fa en 15; el dia 7 eren fàcils i quatre persones les van fer en 25
  // segons o menys. Amb el límit sol, en sortien vuit; ara, només GGG el dia 8.
  const COLLES_RAP = {
    '2026-12-04': { FAS: 25, GGG: 80, H1: 60, H2: 70 },
    '2026-12-05': { FAS: 28, GGG: 90, H1: 65, H2: 75 },
    '2026-12-06': { FAS: 30, GGG: 70, H1: 55, H2: 80 },
    '2026-12-07': { FAS: 26, GGG: 85, H1: 22, H2: 24, E1: 23 },
    '2026-12-08': { FAS: 24, GGG: 15, H1: 60, H2: 70 },
  };
  for (const [dia, qui] of Object.entries(COLLES_RAP)) {
    const v = Object.entries(qui).map(([n, s], k) => ({ n, p: 600, t: Date.parse(dia + 'T18:00:00Z') + k * 600e3, a: 'mob' + n.toLowerCase() + 'xxxxx', c: n + dia, s }));
    store.set('jugat:colles_dia:' + dia, JSON.stringify({ n: v.map(e => e.n), v }));
  }
  posa('2026-12-12');
  t = await parla('/trampes_concurs', 777);
  ok(/Trampes del concurs de Nadal<\/b> \(del 1\/12 al 12\/12\)/.test(t), '/trampes_concurs: tot el concurs, fins avui (' + t.split('\n')[0] + ')');
  ok(/⚡ <b>Massa de pressa<\/b>[^]*<b>LLL<\/b>, 1 vegada: Abecedari 10\/12 \(2\.600 en 50 s\)/.test(t) &&
     /<b>SSS<\/b>, 1 vegada: Sopa de Lletres 10\/12 \(0:41\)/.test(t) && /<b>RAP<\/b>, 1 vegada: Gofra 1\/12 \(★★★★★ en 30 s\)/.test(t),
     'surten els que han anat massa de pressa, amb el joc, el dia i el temps');
  ok(/📱 <b>El mateix mòbil<\/b>[^]*<b>ABC<\/b> i <b>XYZ<\/b>: 1 partida, 1 dia/.test(t) && /<b>OLA<\/b> i <b>OLB<\/b>: 1 partida, 1 dia/.test(t),
     'el mateix mòbil, per parelles (també els dies d\'abans, guardats a part)');
  ok(/📶 <b>La mateixa connexió<\/b>[^]*<b>QQQ<\/b> i <b>RRR<\/b>: 1 partida, 1 dia/.test(t) && !/MMM|NNN/.test(t),
     'la mateixa connexió en poca estona, per parelles; amb hores de diferència, no');
  ok(/⏱ <b>Quant tarda cadascú<\/b>[^]*<b>Gofra<\/b>: RAP 40 s \(30 s\) · LEN 6:40\n/.test(t),
     'quant tarda cadascú a cada joc, del més ràpid al més lent, i la més ràpida de les bones (' + (t.match(/<b>Gofra<\/b>:.*/) || [''])[0] + ')');
  ok(!/<b>Gofra<\/b>:[^\n]*ABC/.test(t), 'a quant tarda només hi surt qui hi ha jugat 3 vegades o més');
  const llamps = t.split('\n\n').find(x => x.startsWith('⚡')) || '';
  ok(/<b>GGG<\/b>, 1 vegada: Quatre Colles 8\/12 \(600 en 15 s\)/.test(llamps),
     '⚡ qui de cop va molt més de pressa que de costum i que tots els altres aquell dia: surt');
  ok(!/<b>FAS<\/b>/.test(llamps), '⚡ qui sempre hi va de pressa no surt cada dia, encara que sigui la més ràpida');
  ok(!/<b>(H1|H2|E1)<\/b>/.test(llamps), '⚡ el dia que el joc era fàcil i molts hi van anar de pressa, no surt ningú');
  ok(/molt més que de costum i que els altres aquell dia/.test(llamps), '⚡ diu què vol dir');
  ok(/Són pistes, no proves/.test(t) && /\/trampes ABC/.test(t), 'diu que són pistes i com veure-ho d\'una persona');
  t = await parla('/trampes_concurs', 888);
  ok(/només ho pot veure/.test(t) && !/RAP/.test(t), '/trampes_concurs: un altre no veu res');
  t = await parla('/trampes_concurs', -1001, false);
  ok(/en privat/.test(t) && !/RAP/.test(t), '/trampes_concurs al grup: tampoc');
  t = await parla('/trampes_setmana', 777);
  ok(/Trampes dels últims 7 dies<\/b> \(del 6\/12 al 12\/12\)/.test(t) && /XYZ/.test(t) && /OLA/.test(t) && !/RAP/.test(t),
     '/trampes_setmana: els últims 7 dies, i prou');
  t = await parla('/trampes RAP', 777);
  ok(/<b>RAP<\/b>, dia per dia \(del concurs de Nadal\)/.test(t) && /<b>1\/12<\/b> Gofra ★★★★★ en 30 s ⚡/.test(t) && /<b>3\/12<\/b> Gofra ★★★☆☆ en 50 s/.test(t),
     '/trampes RAP: les seves partides, dia per dia, amb el temps i el ⚡');
  ok(/<b>Tothom<\/b>, de mitjana: [^\n]*Gofra/.test(t), 'i per comparar, quant hi tarda tothom');
  t = await parla('/trampes abc', 777);
  ok(/<b>ABC<\/b>, dia per dia/.test(t) && /El mateix mòbil que:\n• <b>ABC<\/b> i <b>XYZ<\/b>/.test(t), '/trampes abc (en minúscules): amb qui ha compartit el mòbil');
  t = await parla('/trampes ZZZ', 777);
  ok(/No trobo cap partida de <b>ZZZ<\/b>/.test(t), '/trampes ZZZ: qui no hi ha jugat');
  t = await parla('/trampes 10', 777);
  ok(/Trampes del 10 de desembre<\/b> \(2026-12-10\)/.test(t) && /XYZ/.test(t), '/trampes 10: un dia d\'aquest mes');
  t = await parla('/trampes 2026-12-10', 777);
  ok(/Trampes del 10 de desembre/.test(t) && /XYZ/.test(t), '/trampes 2026-12-10: amb la data sencera');
  t = await parla('/trampes 13', 777);
  ok(/Trampes del 13 de novembre<\/b> \(2026-11-13\)/.test(t), '/trampes 13 quan encara som a dia 12: el del mes passat');
  t = await parla('/trampes 31', 777);
  ok(/no el sé trobar/.test(t), '/trampes 31 (el 31 de novembre no existeix): ho diu');
  t = await parla('/trampes 7', 777);
  ok(/No hi he vist res d'estrany/.test(t), '/trampes 7: el dia fàcil de les Colles, res d\'estrany');
  t = await parla('/trampes 8', 777);
  ok(/⚡ <b>GGG<\/b>: 600 en 15 s/.test(t) && !/FAS/.test(t), '/trampes 8: el ⚡ de GGG, i FAS no, que sempre hi va de pressa');
  t = await parla('/trampes 4', 777);
  ok(!/⚡ <b>FAS/.test(t), '/trampes 4: FAS tampoc, que el dia d\'un dia passat es compara amb els d\'abans i els de després');
  t = await parla('/trampes GGG', 777);
  ok(/<b>8\/12<\/b> Quatre Colles 600 en 15 s ⚡/.test(t) && /<b>4\/12<\/b> Quatre Colles 600 en 1:20(?! ⚡)/.test(t), '/trampes GGG: el ⚡ només el dia 8');
  t = await parla('/trampes FAS', 777);
  ok(/<b>7\/12<\/b> Quatre Colles 600 en 26 s/.test(t) && !/⚡/.test(t.split('\n\n').slice(1, 2).join('')), '/trampes FAS: cap ⚡');
  // un missatge massa llarg per a Telegram es parteix en trossos: 15 inicials
  // des de la mateixa connexió en un quart d'hora són 105 parelles
  { const v = Array.from({ length: 15 }, (_, k) => ({ n: 'P' + String(k).padStart(2, '0'), p: 600, t: Date.parse('2026-12-11T09:00:00Z') + k * 60e3, a: 'mobp' + k + 'xxxxx', c: 'mateixa', s: 100 }));
    store.set('jugat:colles_dia:2026-12-11', JSON.stringify({ n: v.map(e => e.n), v })); }
  const tots = await parlaTots('/trampes_concurs', 777);
  ok(tots.length > 1 && tots.every(x => x.length <= 4096) && tots.join('\n').includes('<b>P00</b> i <b>P14</b>') && tots.join('\n').includes('<b>P13</b> i <b>P14</b>') && /Són pistes/.test(tots.at(-1)),
     'un informe massa llarg surt en ' + tots.length + ' missatges, cap de més de 4.096 lletres, i no se\'n perd res');
  ok(tots.every(x => (x.match(/<b>/g) || []).length === (x.match(/<\/b>/g) || []).length && (x.match(/<i>/g) || []).length === (x.match(/<\/i>/g) || []).length),
     'i cap tros no deixa una negreta o una cursiva a mitges');
  store.delete('jugat:colles_dia:2026-12-11');
  for (const dia of Object.keys(COLLES_RAP)) store.delete('jugat:colles_dia:' + dia);
  // la resta de proves van com abans, amb el rellotge al dia 10
  posa('2026-12-10');

  // ---- el xat de la portada ----
  store.delete('xat');
  const diu = (nom, text) => crida(envTg, 'POST', '/xat', { nom, text });
  let x = await crida(envTg, 'GET', '/xat');
  ok(x.status === 200 && Array.isArray(x.data.missatges) && !x.data.missatges.length, 'el xat comença buit');
  x = await diu('', 'hola');
  ok(x.status === 400 && x.data.error === 'inicials', 'al xat no s\'hi pot escriure sense inicials');
  x = await diu('AI', 'hola');
  ok(x.status === 200 && x.data.missatges.at(-1).n === 'AI', 'amb dues inicials, com als jocs, també s\'hi pot escriure');
  x = await diu('ABCD', 'hola');
  ok(x.status === 400 && x.data.error === 'inicials', 'amb quatre, no');
  store.delete('xat');
  x = await diu('ana', '  Bon dia\u0007 a   tothom!  ');
  const llarg = await diu('ANA', 'x'.repeat(500));
  x = await crida(envTg, 'GET', '/xat');
  ok(x.data.missatges.length === 2 && x.data.missatges[0].n === 'ANA' && x.data.missatges[0].m === 'Bon dia a tothom!' && x.data.missatges[1].m.length === 200,
     'un missatge s\'apunta amb les inicials, net d\'espais i caràcters estranys, i com a molt de 200 lletres');
  await diu('ANA', 'tercer');
  x = await diu('ANA', 'quart');
  ok(x.status === 400 && x.data.error === 'depressa', 'més de 3 missatges en un minut de la mateixa persona: espera');
  x = await diu('BOB', 'jo sí que puc');
  ok(x.status === 200 && x.data.missatges.at(-1).n === 'BOB', 'una altra persona sí que pot escriure');
  x = await diu('BOB', '   ');
  ok(x.status === 400 && x.data.error === 'buit', 'un missatge buit no s\'apunta');
  // el màxim del dia
  const ple = JSON.parse(store.get('xat')); ple.avui = 300; store.set('xat', JSON.stringify(ple));
  x = await diu('CAR', 'massa');
  const g = await crida(envTg, 'GET', '/xat');
  ok(x.status === 400 && x.data.error === 'ple' && g.data.plens, 'passats 300 missatges en un dia, ja no se\'n poden escriure més fins l\'endemà');
  posa('2026-12-12');
  x = await diu('CAR', 'demà sí');
  ok(x.status === 200, 'l\'endemà es torna a poder escriure');
  // només es guarden els últims 100
  const molts = JSON.parse(store.get('xat')); for (let k = 0; k < 120; k++) molts.m.push({ i: 1000 + k, n: 'ZZZ', m: 'm' + k, t: 1 }); store.set('xat', JSON.stringify(molts));
  await diu('DAV', 'l\'últim');
  x = await crida(envTg, 'GET', '/xat');
  ok(x.data.missatges.length === 100 && x.data.missatges.at(-1).m === 'l\'últim', 'es guarden els últims 100 missatges');
  // esborrar-ne un des del privat del bot (només qui porta el concurs)
  t = await parla('/xat', -1001, false);
  ok(/en privat/.test(t), '/xat al grup: només en privat');
  t = await parla('/xat', 888);
  ok(/només ho pot fer/.test(t), '/xat en privat d\'algú altre: no');
  t = await parla('/xat', 777);
  const ultim = x.data.missatges.at(-1).i;
  ok(/últims missatges/.test(t) && t.includes('<b>' + ultim + '</b>') && /DAV/.test(t), '/xat en privat: ensenya els últims amb el número per esborrar-los');
  t = await parla('/xat esborra ' + ultim, 777);
  x = await crida(envTg, 'GET', '/xat');
  ok(/Fet/.test(t) && !x.data.missatges.some(e => e.i === ultim), '/xat esborra N: el missatge ja no hi és');
  t = await parla('/xat esborra 99999', 777);
  ok(/No hi ha cap missatge/.test(t), 'i si el número no hi és, ho diu');
  store.delete('xat');
  Date.now = RELLOTGE;
  net();
}

// cada joc té el seu nom i el seu fitxer, i el fitxer existeix
const fsm = await import('fs');
const codi = fsm.readFileSync(fitxerWorker, 'utf8');
const idsJocs = codi.match(/const JOCS = \{([\s\S]*?)\}/)[1].split('\n').map(l => (l.match(/^\s*(\w+):/) || [])[1]).filter(Boolean);
const fitxa = codi.match(/const FITXA = \{([\s\S]*?)\n\};/)[1];
const fitxers = [...fitxa.matchAll(/^\s*(\w+):\s*\[.*'([\w.]+\.html)'\]/gm)].map(x => [x[1], x[2]]);
const ids = fitxers.map(x => x[0]);
const falten = idsJocs.filter(id => !ids.includes(id));
const noHiSon = fitxers.filter(([, f]) => !fsm.existsSync(new URL('../' + f, import.meta.url)));
ok(!falten.length && !noHiSon.length,
   falten.length ? 'a la FITXA hi falten: ' + falten.join(', ')
   : noHiSon.length ? 'fitxers que no existeixen: ' + noHiSon.map(x => x[1]).join(', ')
   : `els ${ids.length} jocs tenen nom per als missatges i el seu fitxer existeix`);

// ===== LA MEMÒRIA CURTA (amb el Worker de debò, que la té engegada) =====
// Durant el concurs de Nadal es van arribar a fer 50.000 lectures del KV en un
// dia (el pla gratuït en deixa 100.000): cada portada en llegia unes 130.
{
  const kv = new Map();
  let lectures = 0, escriptures = 0;
  const fesKV = () => ({
    get: async k => { lectures++; return kv.has(k) ? kv.get(k) : null; },
    getWithMetadata: async k => { lectures++; return { value: kv.has(k) ? kv.get(k) : null, metadata: null }; },
    put: async (k, v) => { escriptures++; kv.set(k, v); },
    delete: async k => { kv.delete(k); },
    list: async () => ({ keys: [], list_complete: true }),
  });
  // dues instàncies del Worker que comparteixen el mateix KV, cadascuna amb la seva memòria
  const A = { ESPERA_RECLAMA: 0, RECORDS: fesKV() }, B = { ESPERA_RECLAMA: 0, RECORDS: fesKV() };
  // s'espera també el que el Worker deixa fent després de respondre (les feines
  // del dia): si no, alguna escriptura cauria a mig comptar la petició següent
  const fes = async (e, method, path, body) => {
    const despres = [];
    const r = await worker.fetch(new Request('https://x.dev' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body === undefined ? undefined : JSON.stringify(body) }), e, { waitUntil: p => { despres.push(p); } });
    await Promise.all(despres);
    let data = null; try { data = await r.json(); } catch {} return { status: r.status, data };
  };
  const ara = Date.parse('2026-12-06T10:00:00Z'); let t = ara;
  Date.now = () => t;
  const avui = '2026-12-06';
  kv.set('joc:tetris', JSON.stringify([{ n: 'TET', p: 5000, t: 1 }]));
  kv.set('joc:gofra_dia:' + avui, JSON.stringify([{ n: 'GOF', p: 5, t: 1 }]));
  const portada = e => Promise.all([fes(e, 'GET', '/lliga?nom=ZZZ'), fes(e, 'GET', '/records'), fes(e, 'POST', '/visita', { a: 'aparell1', j: 'index' })]);
  lectures = 0; await portada(A); const primera = lectures;
  t += 5000; lectures = 0; await portada(A); const segona = lectures;
  ok(segona <= 12 && primera > segona,
     `obrir la portada un altre cop poc després gasta ${segona} lectures del KV (la primera vegada, ${primera}; abans eren unes 130 cada vegada)`);
  let r = await fes(A, 'GET', '/records');
  ok(r.data.tetris[0].n === 'TET' && Object.keys(r.data).length > 40, 'els rècords de tots els jocs surten d\'una sola clau (resum), i hi són tots');
  // un rècord nou surt de seguida a la llista de tots, també des de l'altra instància
  t += 1000; await fes(B, 'POST', '/records/tetris', { nom: 'NOU', punts: 9000 });
  r = await fes(B, 'GET', '/records');
  ok(r.data.tetris[0].n === 'NOU', 'un rècord nou surt de seguida a la llista de tots els jocs');
  // dues partides del dia des de dues instàncies: cap no es perd, encara que una tingui la taula a la memòria
  await fes(A, 'GET', '/lliga');            // A recorda la taula d'avui de la Gofra
  t += 1000; await fes(B, 'POST', '/records/gofra_dia/' + avui, { nom: 'BBB', punts: 4 });
  t += 1000; await fes(A, 'POST', '/records/gofra_dia/' + avui, { nom: 'AAA', punts: 3 });
  const taula = JSON.parse(kv.get('joc:gofra_dia:' + avui)).map(e => e.n).join(',');
  ok(taula === 'GOF,BBB,AAA', `dues partides del dia enviades a dues instàncies alhora no es trepitgen (${taula})`);
  r = await fes(A, 'GET', '/lliga?nom=AAA');
  ok(r.data.fets && r.data.fets.includes('gofra_dia'), 'i la instància que l\'ha desada ja la veu feta, sense esperar');
  // passat el mig minut, la memòria es renova
  t += 40000; lectures = 0; await fes(B, 'GET', '/lliga');
  ok(lectures > 0, 'passat el mig minut, es torna a llegir el KV (no es queda amb dades velles)');
  // les feines del dia (avisos, tancar la setmana) un sol cop per instància i dia
  t = Date.parse('2026-12-07T10:00:00Z'); lectures = 0; await fes(A, 'GET', '/records/tetris'); const dema1 = lectures;
  t += 60000; lectures = 0; await fes(A, 'GET', '/records/tetris'); const dema2 = lectures;
  ok(dema2 <= 1 && dema1 > dema2, `les comprovacions del dia es fan un cop: ${dema1} lectures la primera petició del dia, ${dema2} la següent`);
  // Les escriptures (el pla gratuït en deixa 1.000 al dia). Una puntuació que
  // no entra als 10 millors no ha de gastar-ne cap, i una que hi entra sense
  // canviar qui mana, només la de la taula (el resum no cal tocar-lo).
  kv.set('joc:tetris', JSON.stringify(Array.from({ length: 10 }, (_, i) => ({ n: 'T' + String(i).padStart(2, '0'), p: 10000 - i * 100, t: i }))));
  await fes(A, 'GET', '/records');         // que el resum hi sigui
  t += 1000; escriptures = 0; r = await fes(A, 'POST', '/records/tetris', { nom: 'BAX', punts: 50 });
  const fora = escriptures;
  t += 1000; escriptures = 0; await fes(A, 'POST', '/records/tetris', { nom: 'MIG', punts: 9550 });
  const mig = escriptures, taulaT = JSON.parse(kv.get('joc:tetris'));
  t += 1000; escriptures = 0; await fes(A, 'POST', '/records/tetris', { nom: 'TOP', punts: 20000 });
  const top = escriptures;
  r = await fes(B, 'GET', '/records');
  ok(fora === 0 && r.status === 200 && mig === 1 && taulaT.some(e => e.n === 'MIG') && top === 2 && r.data.tetris[0].n === 'TOP',
     `una puntuació fora dels 10 no escriu res (${fora}); dins sense ser primer, només la taula (${mig}); un primer nou, la taula i el resum (${top})`);
  // les estrelles acumulades de la Gofra: qui no és als 10 ja no gasta res
  kv.set('joc:gofra', JSON.stringify(Array.from({ length: 10 }, (_, i) => ({ n: 'G' + String(i).padStart(2, '0'), p: 500 - i, t: i }))));
  t += 1000; escriptures = 0; await fes(A, 'POST', '/records/gofra', { nom: 'NOV', punts: 30 });
  ok(escriptures === 0, `les estrelles acumulades de qui no és als 10 no escriuen res (${escriptures})`);
  Date.now = RELLOTGE;
}

// ===== LES QUE ES QUEDEN A MITGES =====
// L'usuari va voler que qui deixa una partida del dia a mitges tingui els punts
// que portava. El mòbil els envia en sortir (/mitges), i la primera petició de
// l'endemà els posa a la taula, abans del podi del matí i de tancar la setmana.
{
  const kv = new Map(), md = new Map();
  let escriptures = 0;
  const RECORDS = {
    get: async k => (kv.has(k) ? kv.get(k) : null),
    getWithMetadata: async k => ({ value: kv.has(k) ? kv.get(k) : null, metadata: md.get(k) || null }),
    put: async (k, v, o) => { escriptures++; kv.set(k, v); if (o && o.metadata) md.set(k, o.metadata); else md.delete(k); },
    delete: async k => { kv.delete(k); md.delete(k); },
    list: async ({ prefix = '', cursor } = {}) => {        // de dos en dos, com el cursor de debò
      const totes = [...kv.keys()].filter(k => k.startsWith(prefix)).sort(), i = cursor ? Number(cursor) : 0;
      return { keys: totes.slice(i, i + 2).map(name => ({ name, metadata: md.get(name) })), list_complete: i + 2 >= totes.length, cursor: i + 2 >= totes.length ? undefined : String(i + 2) };
    },
  };
  // amb el bot i un grup; cada `instancia()` és un Worker acabat d'engegar
  const instancia = () => ({ RECORDS: { ...RECORDS }, TELEGRAM_TOKEN: TOKEN, ESPERA_RECLAMA: 5, MEMORIA: 0 });
  const W = instancia();
  const posa = (dia, h = '12:00') => { Date.now = () => Date.parse(dia + 'T' + h + ':00Z'); };
  const mig = (joc, dia, cos, ip) => crida(W, 'POST', '/mitges/' + joc + '/' + dia, cos, ip ? { 'CF-Connecting-IP': ip } : {});
  const acaba = (joc, dia, cos, ip) => crida(W, 'POST', '/records/' + joc + '/' + dia, cos, ip ? { 'CF-Connecting-IP': ip } : {});
  const taula = (joc, dia) => JSON.parse(kv.get('joc:' + joc + ':' + dia) || '[]').map(e => e.n + e.p).join();
  const jugat = (joc, dia) => JSON.parse(kv.get('jugat:' + joc + ':' + dia) || '{"n":[]}');
  const lliga = async (nom = '') => (await crida(W, 'GET', '/lliga' + (nom ? '?nom=' + nom : ''))).data;
  kv.set('telegram:xat', '-1001');
  kv.set('telegram:jocs-anunciats', JSON.stringify(codi_fitxers()));
  function codi_fitxers() { return [...new Set([...fs.readFileSync(new URL('../worker/records.js', import.meta.url), 'utf8').matchAll(/'([\w.]+\.html)'/g)].map(x => x[1]))]; }
  kv.set('lliga:palmares', JSON.stringify([{ s: '2026-12-21', podi: [], pausa: true }]));

  // dissabte 2 de gener del 2027
  const DS = '2027-01-02', DG = '2027-01-03', DL = '2027-01-04';
  posa(DS, '18:00');
  let r = await mig('lletres_dia', DS, { nom: 'ANA', punts: 22, a: 'mobil0001', s: null }, '1.1.1.1');
  ok(r.status === 200 && kv.has('mitges:' + DS + ':lletres_dia:ANA') && !taula('lletres_dia', DS) && !(await lliga('ANA')).fets.includes('lletres_dia'),
     'a mitges: els punts es guarden a part, a la taula d\'avui encara no hi surten i la portada no la dona per feta');
  escriptures = 0;
  await mig('lletres_dia', DS, { nom: 'ANA', punts: 15, a: 'mobil0001' });
  const menys = md.get('mitges:' + DS + ':lletres_dia:ANA').p, gasta = escriptures;
  await mig('lletres_dia', DS, { nom: 'ANA', punts: 30, a: 'mobil0001' }, '1.1.1.1');
  ok(menys === 22 && gasta === 0 && md.get('mitges:' + DS + ':lletres_dia:ANA').p === 30, 'si hi torna i en fa més, es queden els nous; els que no pugen no gasten cap escriptura');
  await mig('lletres_dia', DS, { nom: 'BOB', punts: 40, a: 'mobil0002' });
  posa(DS, '19:00');
  r = await acaba('lletres_dia', DS, { nom: 'BOB', punts: 55, a: 'mobil0002', s: 900 });
  await acaba('lletres_dia', DS, { nom: 'CAR', punts: 25, a: 'mobil0003', s: 500 });
  ok(r.data.posicio === 1 && !r.data.repetida && taula('lletres_dia', DS) === 'BOB55,CAR25', 'qui l\'acaba el mateix dia, com sempre: compta l\'acabada');
  await mig('poble_dia', DS, { nom: 'DAN', punts: 388, a: 'mobil0004' });
  // el que no val
  const dolentes = [await mig('inventat_dia', DS, { nom: 'ANA', punts: 5 }), await mig('lletres_dia', DS, { nom: 'ZZZ', punts: 9999 }), await mig('lletres_dia', DS, { nom: 'ZZZ', punts: 0 }),
    await mig('lletres_dia', DS, { nom: '', punts: 12 }), await mig('lletres_dia', 'ahir', { nom: 'ZZZ', punts: 12 })];
  r = await mig('lletres_dia', '2027-01-01', { nom: 'ZZZ', punts: 12 });
  ok(dolentes.every(x => x.status === 400) && r.data.tard && ![...kv.keys()].some(k => /^mitges:.*ZZZ|inventat|AAA/.test(k)), 'un joc inventat, massa punts, zero, sense inicials o un altre dia: no es guarda res');

  // l'endemà, la primera petició ho posa a la taula abans del podi
  posa(DG, '06:30'); enviats.length = 0;
  await Promise.all([crida(W, 'GET', '/lliga'), crida(instancia(), 'GET', '/records'), crida(instancia(), 'POST', '/visita', { a: 'aparell9', j: 'index' })]);
  ok(taula('lletres_dia', DS) === 'BOB55,ANA30,CAR25' && taula('poble_dia', DS) === 'DAN388' && jugat('lletres_dia', DS).n.sort().join() === 'ANA,BOB,CAR',
     'l\'endemà, la primera petició posa a la taula les que es van quedar a mitges, un sol cop encara que n\'arribin tres alhora: ' + taula('lletres_dia', DS));
  const podi = missatges().filter(m => /partida del dia<\/b> d'ahir/.test(m.cos.text)).map(m => m.cos.text);
  ok(podi.some(t => /Lletres/.test(t) && /🥇 <b>BOB<\/b>[^]*🥈 <b>ANA<\/b>[^]*🥉 <b>CAR<\/b>/.test(t)) && podi.some(t => /Poble/.test(t) && /<b>DAN<\/b>/.test(t)),
     'i el podi del matí ja les porta');
  const l = await lliga('ANA');
  ok((await crida(W, 'GET', '/lliga/detall?nom=ANA')).data.dies.some(d => d.dia === DS && d.jocs.some(f => f.joc === 'Les Lletres' && f.pos === 2 && f.p === 8)) && l.classificacio.find(e => e.n === 'ANA').p === 8,
     'a la lliga, ANA té els 8 punts del segon lloc d\'ahir');
  // el mòbil també les envia l'endemà (per si en sortir no hi havia cobertura)
  escriptures = 0;
  r = await acaba('lletres_dia', DS, { nom: 'ANA', punts: 30, a: 'mobil0001', m: 1 });
  ok(!r.data.repetida && r.data.posicio === 2 && escriptures === 0 && taula('lletres_dia', DS) === 'BOB55,ANA30,CAR25', 'si el mòbil també l\'envia l\'endemà, no hi surt dues vegades ni gasta res');
  r = await acaba('lletres_dia', DS, { nom: 'ANA', punts: 34, a: 'mobil0001', m: 1 });
  ok(taula('lletres_dia', DS) === 'BOB55,ANA34,CAR25', 'i si en portava més dels que van arribar en sortir, es queden els bons');
  r = await acaba('lletres_dia', DS, { nom: 'EVA', punts: 20, a: 'mobil0005', m: 1 });
  ok(r.data.posicio === 4 && taula('lletres_dia', DS) === 'BOB55,ANA34,CAR25,EVA20', 'la de qui va sortir sense cobertura entra quan l\'envia el mòbil');
  // al final arriba l'acabada (es va acabar sense cobertura): mana l'acabada, i ja no es pot canviar
  r = await acaba('lletres_dia', DS, { nom: 'ANA', punts: 60, a: 'mobil0001', s: 1200 });
  const acabada = !r.data.repetida && r.data.posicio === 1 && taula('lletres_dia', DS) === 'ANA60,BOB55,CAR25,EVA20';
  r = await acaba('lletres_dia', DS, { nom: 'ANA', punts: 80, a: 'mobil0009', s: 1300 });
  ok(acabada && r.data.repetida && taula('lletres_dia', DS) === 'ANA60,BOB55,CAR25,EVA20', 'si després arriba l\'acabada, mana ella; i a partir d\'aquí, com sempre, només compta la primera');
  r = await acaba('lletres_dia', DS, { nom: 'BOB', punts: 70, a: 'mobil0002', m: 1 });
  ok(r.data.repetida && taula('lletres_dia', DS) === 'ANA60,BOB55,CAR25,EVA20', 'i una de deixada a mitges no pot canviar mai una d\'acabada');
  const v = jugat('lletres_dia', DS).v;
  ok(v.filter(e => e.n === 'ANA').length === 1 && !v.find(e => e.n === 'ANA').m && v.find(e => e.n === 'EVA').m === 1 && v.find(e => e.n === 'EVA').s === null, 'per a les pistes de les trampes, cada persona hi surt un cop, i les de mitges van sense temps');

  // diumenge al vespre, l'últim dia de la setmana: ANA i DAN en deixen a mitges
  posa(DG, '21:00');
  await acaba('impremta_dia', DG, { nom: 'BOB', punts: 4000, a: 'mobil0002', s: 2000 });
  await mig('impremta_dia', DG, { nom: 'ANA', punts: 9000, a: 'mobil0001' });
  await mig('colles_dia', DG, { nom: 'DAN', punts: 200, a: 'mobil0004' });
  const abans = (await lliga()).classificacio.map(e => e.n + e.p).join();
  // dilluns al matí, la primera petició: la setmana es tanca amb elles a dins, i la nova comença de zero
  posa(DL, '06:30'); enviats.length = 0;
  const nova = await lliga();
  const pal = JSON.parse(kv.get('lliga:palmares')).find(e => e.s === '2026-12-28');
  const punts = n => (pal.podi.find(e => e.n === n) || {}).p;
  ok(taula('impremta_dia', DG) === 'ANA9000,BOB4000' && taula('colles_dia', DG) === 'DAN200' && punts('ANA') === 20 && punts('DAN') === 20 && punts('BOB') === 16,
     `les de diumenge al vespre entren a la setmana que es tanca dilluns (diumenge a la nit: ${abans}; al palmarès: ${pal.podi.map(e => e.n + e.p).join()})`);
  const lun = missatges().find(m => /La <b>lliga de la setmana<\/b> la guanya/.test(m.cos.text));
  ok(lun && /<b>ANA<\/b> 20 punts/.test(lun.cos.text) && /<b>BOB<\/b> 16 punts/.test(lun.cos.text), 'i el bot anuncia la setmana amb elles');
  ok(nova.setmana === DL && nova.classificacio.length === 0, 'dilluns, la lliga nova comença de zero per a tothom');
  // i una de diumenge que arriba dilluns no hi suma res
  await acaba('impremta_dia', DG, { nom: 'CAR', punts: 5000, a: 'mobil0003', m: 1 });
  await acaba('impremta_dia', DG, { nom: 'EVA', punts: 6000, a: 'mobil0005', s: 900 });
  ok((await lliga()).classificacio.length === 0 && taula('impremta_dia', DG) === 'ANA9000,EVA6000,CAR5000,BOB4000', 'una de diumenge que arriba dilluns va a la taula de diumenge, i a la lliga nova no hi suma res');
  // a les pistes privades del bot, es veu que era a mitges (i sense cap temps)
  enviats.length = 0;
  await crida(W, 'POST', '/telegram', { update_id: 1, message: { message_id: 1, text: '/trampes EVA', chat: { id: 77, type: 'private' } } }, { 'X-Telegram-Bot-Api-Secret-Token': SECRET });
  const pistes = missatges().map(m => m.cos.text).join('\n');
  ok(/Lletres 20 \(a mitges\)(?! en)/.test(pistes), 'a /trampes EVA, la que va deixar a mitges ho diu: ' + (pistes.match(/[^·>\n]*\(a mitges\)[^·\n]*/) || [pistes.slice(0, 200)])[0].trim());
  // A primera hora arriben alhora la feina de recollir-les i el que envien els
  // mòbils (el de qui la va deixar a mitges, i el de qui l'acaba passada la
  // mitjanit). Amb un KV que triga, com el de debò, cap no n'ha de trepitjar cap altra.
  {
    let perdudes = 0;
    for (let i = 0; i < 40; i++) {
      const k2 = new Map(), m2 = new Map(), triga = () => new Promise(ok => setTimeout(ok, 1 + (i * 7 + k2.size * 3 + Math.random() * 40) % 9));
      const R2 = { get: async k => { await triga(); return k2.has(k) ? k2.get(k) : null; }, getWithMetadata: async k => { await triga(); return { value: k2.get(k) ?? null, metadata: m2.get(k) || null }; },
        put: async (k, v, o) => { await triga(); k2.set(k, v); if (o && o.metadata) m2.set(k, o.metadata); }, delete: async k => { k2.delete(k); },
        list: async ({ prefix = '' } = {}) => { await triga(); return { keys: [...k2.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name, metadata: m2.get(name) })), list_complete: true }; } };
      const env = { RECORDS: R2, ESPERA_RECLAMA: 0 }, feines = [];             // la memòria engegada, com el de debò
      const fes = (method, path, body, e = env) => worker.fetch(new Request('https://x.dev' + path, { method, body: body && JSON.stringify(body) }), e, { waitUntil: p => { feines.push(p); } });
      posa(DS, '20:00');
      for (const [n, p] of [['ANA', 330], ['BOB', 200], ['CAR', 100]]) await fes('POST', '/mitges/xifres_dia/' + DS, { nom: n, punts: p, a: 'mobil' + n.toLowerCase() + '1' });
      posa(DG, '06:00');
      const altra = i % 2 ? env : { ...env, RECORDS: { ...R2 } };             // la mateixa instància, o una altra
      await Promise.all([fes('GET', '/lliga'), new Promise(ok => setTimeout(ok, i % 5 * 3)).then(() => Promise.all([
        fes('POST', '/records/xifres_dia/' + DS, { nom: 'ANA', punts: 330, a: 'mobilana1', s: null, m: 1 }, altra)]))]);
      await Promise.all(feines);
      if (i % 4 === 0) {                                                       // i la primera petició del dia és la de qui l'acaba
        k2.clear(); m2.clear(); feines.length = 0; posa(DS, '20:00');
        for (const [n, p] of [['ANA', 330], ['BOB', 200], ['CAR', 100]]) await fes('POST', '/mitges/xifres_dia/' + DS, { nom: n, punts: p, a: 'mobil' + n.toLowerCase() + '1' });
        posa(DG, '06:00');
        await fes('POST', '/records/xifres_dia/' + DS, { nom: 'ANA', punts: 480, a: 'mobilana1', s: 900 }, { ...env, RECORDS: { ...R2 } });
        await Promise.all(feines);
        if (JSON.parse(k2.get('joc:xifres_dia:' + DS)).map(e => e.n + e.p).join() !== 'ANA480,BOB200,CAR100') perdudes++;
      } else if (JSON.parse(k2.get('joc:xifres_dia:' + DS)).map(e => e.n + e.p).join() !== 'ANA330,BOB200,CAR100' || JSON.parse(k2.get('jugat:xifres_dia:' + DS)).n.length !== 3) perdudes++;
    }
    ok(perdudes === 0, `a primera hora, el que recull el Worker i el que envien els mòbils no es trepitgen (${perdudes} vegades de 40)`);
    // Les feines d'un dia encara corrien quan toquen les dotze: no han de donar
    // per recollit el dia que s'acaba (llavors aquelles partides no s'apuntarien mai).
    const k3 = new Map(), m3 = new Map(), feines = []; let llistes = 0, obre, porta = new Promise(ok => { obre = ok; });
    const R3 = { get: async k => k3.get(k) ?? null, getWithMetadata: async k => ({ value: k3.get(k) ?? null, metadata: m3.get(k) || null }),
      put: async (k, v, o) => { k3.set(k, v); if (o && o.metadata) m3.set(k, o.metadata); }, delete: async k => { k3.delete(k); },
      list: async ({ prefix = '' } = {}) => { if (prefix.startsWith('mitges:') && ++llistes === 3) await porta;
        return { keys: [...k3.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name, metadata: m3.get(name) })), list_complete: true }; } };
    const fes = (method, path, body) => worker.fetch(new Request('https://x.dev' + path, { method, body: body && JSON.stringify(body) }), { RECORDS: { ...R3 }, ESPERA_RECLAMA: 0 }, { waitUntil: p => { feines.push(p); } });
    posa(DS, '22:59'); await fes('POST', '/mitges/xifres_dia/' + DS, { nom: 'ANA', punts: 330, a: 'mobilana1' });
    for (let i = 0; i < 50 && llistes < 3; i++) await new Promise(ok => setTimeout(ok, 1));
    const aMigFer = llistes === 3 && !k3.has('mitges:fet');
    posa(DG, '00:01'); obre(); await Promise.all(feines);                      // les dotze, a mig fer
    await fes('GET', '/lliga'); await Promise.all(feines);
    ok(aMigFer && JSON.parse(k3.get('joc:xifres_dia:' + DS) || '[]').map(e => e.n + e.p).join() === 'ANA330', 'si toquen les dotze a mig fer les feines del dia, les partides a mitges tampoc no es perden');
    posa(DL, '06:40');
  }
  // la còpia de seguretat no porta res d'això ni els mòbils
  const c = await fesCopia(async cami => (await worker.fetch(new Request('https://x.dev' + cami), W)).json());
  ok(!Object.keys(c.claus).some(k => k.startsWith('mitges')) && !JSON.stringify(c.claus).includes('mobil000'), 'a la còpia pública no hi surten ni els mòbils ni les partides a mitges');

  // la nit que canvia l'hora (diumenge 28 de març del 2027), dilluns a dos quarts d'una de la matinada
  posa('2027-03-28', '19:00'); await mig('colles_dia', '2027-03-28', { nom: 'ANA', punts: 300, a: 'mobil0001' });
  posa('2027-03-28', '22:30'); await lliga();
  ok(taula('colles_dia', '2027-03-28') === 'ANA300', 'i la nit que canvia l\'hora, també (dilluns a les 00:30)');

  // el dilluns 28 de desembre: el que es va jugar durant el concurs i la pausa no compta per a la lliga nova
  kv.clear(); md.clear(); kv.set('telegram:xat', '-1001');
  posa('2026-12-24', '20:00'); await acaba('gofra_dia', '2026-12-24', { nom: 'ANA', punts: 5, a: 'mobil0001', s: 300 });
  posa('2026-12-27', '21:00');
  await acaba('impremta_dia', '2026-12-27', { nom: 'BOB', punts: 8000, a: 'mobil0002', s: 2000 });
  await mig('impremta_dia', '2026-12-27', { nom: 'ANA', punts: 9000, a: 'mobil0001' });
  posa('2026-12-28', '05:00'); enviats.length = 0;
  const l28 = await lliga('ANA');
  ok(l28.setmana === '2026-12-28' && l28.classificacio.length === 0 && l28.fets.length === 0 && taula('impremta_dia', '2026-12-27') === 'ANA9000,BOB8000',
     'el dilluns 28 de desembre tothom comença de zero: ni les del concurs de Nadal ni les de diumenge a mitges no hi sumen');
  const torna = missatges().find(m => /Torna la lliga de la setmana/.test(m.cos.text));
  ok(torna && /Tothom comença de zero/.test(torna.cos.text), 'i el bot ho diu');
  enviats.length = 0;
  await crida(W, 'POST', '/telegram', { update_id: 1, message: { message_id: 1, text: '/lliga', chat: { id: 77, type: 'private' } } }, { 'X-Telegram-Bot-Api-Secret-Token': SECRET });
  const buit = missatges().map(m => m.cos.text).join('\n');
  ok(/comença de zero/.test(buit) && /Avui compten per a la lliga/.test(buit) && (buit.match(/^• /gm) || []).length === 5, 'i /lliga, quan encara no hi té punts ningú, ho diu i diu quins 5 jocs compten avui');
  await acaba('impremta_dia', '2026-12-28', { nom: 'CAR', punts: 100, a: 'mobil0003', s: 900 });
  ok((await lliga()).classificacio.map(e => e.n + e.p).join() === 'CAR10', 'i el primer que juga dilluns ja surt amb els seus punts');
  // amb el rellotge del mòbil avançat, la d'un dia que encara no ha començat no s'apunta
  const prova = async (dia, h) => { posa(dia, h); return (await acaba('gofra_dia', '2027-01-04', { nom: 'AVA', punts: 5, a: 'mobil0007', s: 300 })).status; };
  const quan = [await prova('2027-01-02', '12:00'), await prova('2027-01-03', '12:00'), await prova('2027-01-03', '21:30')], buida = !taula('gofra_dia', '2027-01-04');
  ok(quan.join() === '400,400,400' && buida && await prova('2027-01-03', '22:30') === 200 && taula('gofra_dia', '2027-01-04') === 'AVA5',
     'amb el rellotge avançat no es pot tenir cap punt de dilluns el dissabte ni el diumenge (només hi ha una hora de marge)');
  Date.now = RELLOTGE;
}

// ===== LA FEINA DEL MATÍ HA DE CABRE EN 30 SEGONS =====
// Cloudflare talla el que es fa després de respondre quan passen 30 segons, i
// els missatges que quedaven no sortirien. El dilluns és el dia que n'hi ha més:
// les d'ahir a mitges, tancar la setmana, el podi de cada joc, qui guanya la
// setmana i quins jocs compten avui. Aquí hi ha gent a tots els jocs del dia,
// un KV i un Telegram ben lents i 6 connexions alhora, que són les que hi deixen
// fer. El rellotge és de mentida: no s'espera res de debò.
{
  const src = fs.readFileSync(new URL('../worker/records.js', import.meta.url), 'utf8'), des = src.indexOf('const ANUNCIA_DIARI = {');
  const jocs = [...src.slice(des, src.indexOf('\n};', des)).matchAll(/^  (\w+_dia):/gm)].map(m => m[1]);
  const mati = async falla => {                                                // falla: quin missatge no pot sortir
    const kv = new Map([['telegram:xat', '-1001']]), md = new Map(), cua = [], esperen = [], surten = [];
    const base = Date.parse('2027-01-04T05:00:00Z'), espera = globalThis.setTimeout, xarxa = globalThis.fetch;
    let ara = 0, obertes = 0, respost = 0, fi = false, enviaments = 0;
    const dorm = ms => new Promise(ok => { cua.push([ara + ms, ok]); });
    const triga = async ms => { if (obertes >= 6) await new Promise(ok => esperen.push(ok)); obertes++; await dorm(ms); obertes--; if (esperen.length) esperen.shift()(); };
    const lent = {
      get: async k => { await triga(100); return kv.get(k) ?? null; },
      getWithMetadata: async k => { await triga(100); return { value: kv.get(k) ?? null, metadata: md.get(k) || null }; },
      put: async (k, v, o) => { await triga(400); kv.set(k, v); if (o && o.metadata) md.set(k, o.metadata); },
      delete: async k => { await triga(400); kv.delete(k); },
      list: async ({ prefix = '' } = {}) => { await triga(200); return { keys: [...kv.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name, metadata: md.get(name) })), list_complete: true }; },
    };
    // el concurs de Nadal, tancat; el palmarès, fins a la setmana d'abans; i cap joc nou per dir
    kv.set('nadal:2026:final', JSON.stringify({ any: 2026, top: [{ n: 'ANA', p: 90 }] })); kv.set('telegram:anunciat:nadal', '2026');
    kv.set('lliga:palmares', JSON.stringify([{ s: '2026-12-21', podi: [], pausa: true }]));
    kv.set('telegram:jocs-anunciats', JSON.stringify(fs.readdirSync(new URL('..', import.meta.url)).filter(x => x.endsWith('.html'))));
    const nom = i => 'A' + String.fromCharCode(65 + i);
    for (let d = 28; d <= 34; d++) for (const j of jocs) {
      const dia = d > 31 ? '2027-01-0' + (d - 31) : '2026-12-' + d;
      kv.set(`joc:${j}:${dia}`, JSON.stringify(Array.from({ length: 10 }, (_, i) => ({ n: nom(i), p: 500 - i, t: i }))));
      kv.set(`jugat:${j}:${dia}`, JSON.stringify({ n: Array.from({ length: 14 }, (_, i) => nom(i)), v: [] }));
    }
    for (const j of ['impremta', 'xifres', 'lletres', 'abecedari', 'abecedari_dificil', 'colles', 'poble', 'botifarra']) for (let i = 0; i < 8; i++) {
      const k = `mitges:2027-01-03:${j}_dia:M${i}`; kv.set(k, '1'); md.set(k, { p: 100 + i, t: i, a: 'mobil00' + i, c: 'x' });
    }
    globalThis.fetch = async (u, o) => { await triga(400); if (++enviaments === falla) throw new Error('Telegram no respon'); surten.push(JSON.parse(o.body).text); return new Response('{"ok":true,"result":{}}'); };
    globalThis.setTimeout = (f, ms = 0) => { dorm(ms).then(f); return 0; };
    Date.now = () => base + ara;
    const feines = [], tot = (async () => {
      await worker.fetch(new Request('https://x.dev/lliga?nom=AA'), { RECORDS: lent, TELEGRAM_TOKEN: TOKEN }, { waitUntil: p => { feines.push(p); } });
      respost = ara; await Promise.all(feines); fi = true;
    })();
    while (!fi) { await new Promise(ok => setImmediate(ok)); if (fi || !cua.length) continue; cua.sort((a, b) => a[0] - b[0]); const [t, segueix] = cua.shift(); ara = Math.max(ara, t); segueix(); }
    await tot; globalThis.setTimeout = espera; globalThis.fetch = xarxa; Date.now = RELLOTGE;
    const podis = surten.filter(t => /partida del dia<\/b> d'ahir/.test(t)).length, setmana = surten.findIndex(t => /lliga de la setmana<\/b> la guanya/.test(t));
    return { kv, segons: (ara - respost) / 1000, podis, setmana, text: surten[setmana] || '', ordre: setmana === podis && surten.length === podis + 2 && /Avui compten per a la lliga/.test(surten.at(-1)) };
  };
  const m = await mati(0), f = await mati(3);
  ok(jocs.length >= 19 && m.podis === jocs.length && m.ordre && m.segons < 26,
     `un dilluns amb gent als ${jocs.length} jocs i el KV lent, la feina del matí s'acaba abans dels 30 segons (${m.segons.toFixed(1)} s) i surt tot per ordre: els podis, qui guanya la setmana i els jocs d'avui`);
  ok(f.podis === jocs.length - 1 && f.ordre, `i si un missatge no pot sortir, els altres sí (${f.podis} podis de ${jocs.length})`);
  ok(/tothom torna a començar de zero/.test(m.text) && !/totes les partides/.test(m.text), 'qui guanya la setmana ja no diu que hi compten totes les partides (només en compten 5 cada dia)');
  ok(JSON.parse(m.kv.get('joc:lletres_dia:2027-01-03')).length === 10 && JSON.parse(m.kv.get('jugat:lletres_dia:2027-01-03')).n.length === 22 && m.kv.get('mitges:fet') === '2027-01-03', 'i les 64 d\'ahir a mitges queden totes apuntades');
}

// ===== LA CÒPIA DE SEGURETAT I L'ASSAIG DEL FINAL DEL CONCURS =====
{
  Date.now = RELLOTGE;
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true, result: true }));
  store.clear(); meta.clear();
  const dies = ['2026-12-01', '2026-12-02', '2026-12-24'];
  for (const d of dies) for (const j of ['gofra_dia', 'penjat_dia', 'estel_dia']) {
    store.set('joc:' + j + ':' + d, JSON.stringify([{ n: 'ANA', p: 5, t: 1 }, { n: 'BOB', p: 4, t: 2 }, { n: 'CAR', p: 3, t: 3 }]));
    store.set('jugat:' + j + ':' + d, JSON.stringify({ n: ['ANA', 'BOB', 'CAR', 'DAN'], v: [{ n: 'ANA', a: 'mobilsecret', c: 'abcd1234' }] }));
  }
  store.set('joc:tetris', JSON.stringify([{ n: 'TET', p: 5000, t: 1 }]));
  store.set('lliga:palmares', JSON.stringify([{ setmana: '2026-11-23', podi: [] }]));
  store.set('xat', JSON.stringify({ dia: '', avui: 0, ultim: 1, m: [{ i: 1, n: 'ANA', m: 'hola', t: 1 }] }));
  store.set('telegram:xat', '-1001'); store.set('telegram:vigilant', '777'); store.set('visita:2026-12-02:aparell1', '');
  const demana = async cami => (await worker.fetch(new Request('https://x.dev' + cami), env)).json();
  const c = await fesCopia(demana);
  const k = Object.keys(c.claus);
  ok(c.quantes === 3 * 3 * 2 + 3 && k.includes('joc:tetris') && k.includes('lliga:palmares') && k.includes('xat') && k.includes('jugat:penjat_dia:2026-12-24'),
     `la còpia porta totes les taules, qui ha jugat, el palmarès i el xat, encara que el KV les doni de dues en dues (${c.quantes})`);
  ok(!k.some(x => /^telegram:|^visita:/.test(x)) && !JSON.stringify(c.claus).includes('mobilsecret') && JSON.parse(c.claus['jugat:gofra_dia:2026-12-01'].v).length === 4,
     'i no hi surt res privat: ni el bot, ni les visites, ni el mòbil i la connexió de les trampes (de qui ha jugat, només les inicials)');
  const ara = 2000000000;
  const w = perEscriure({ a: { v: '1' }, b: { v: '2', fi: ara + 3600 }, c: { v: '3', fi: ara - 10 } }, ara);
  ok(w.length === 2 && w[1].expiration === ara + 3600 && !w.some(x => x.key === 'c'), 'per tornar-la al KV, les que ja haurien caducat no es tornen a posar');
  // l'assaig del final del concurs, amb aquesta còpia
  const tmp = path.join(os.tmpdir(), 'copia-prova-' + process.pid + '.json');
  fs.writeFileSync(tmp, JSON.stringify(c.claus));
  const sortida = execFileSync('node', [new URL('./assaig-nadal.mjs', import.meta.url).pathname, tmp], { encoding: 'utf8' });
  fs.unlinkSync(tmp);
  ok(/✓ El concurs es tanca/.test(sortida) && /1\. ANA  90 punts/.test(sortida) && /✓ El bot enviaria al grup/.test(sortida) && /l.ha guanyat ANA amb 90 punts/.test(sortida) && /mode «final»/.test(sortida),
     "l'assaig del dia 25 tanca el concurs, ANA el guanya amb 90 punts i el bot ho diria una vegada:\n" + sortida.split('\n').slice(0, 6).join('\n'));
}

console.log(malament ? `\n${malament} coses malament` : '\nel Worker, bé');
process.exit(malament ? 1 : 0);
