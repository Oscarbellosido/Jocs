/**
 * jocs-records — taula de records compartida per tothom qui juga a Jocs.
 *
 * Es desplega com un Worker de Cloudflare amb un espai KV lligat amb el
 * nom RECORDS. Cada joc hi guarda una llista dels 10 millors.
 *
 *   GET  /records          -> els 10 millors de tots els jocs
 *   GET  /records/tetris   -> els 10 millors d'un joc
 *   POST /records/tetris   -> {"nom":"ABC","punts":1234}
 *                             afegeix la puntuacio i retorna el top 10
 *
 * El codi corre al navegador de qui juga, aixi que qualsevol pot enviar
 * una puntuacio inventada. Per aixo es valida el que es pot: nom de tres
 * lletres, punts enters i un sostre raonable per joc.
 *
 * TELEGRAM (opcional: sense la clau, tot va igual que abans i no s'envia res)
 *
 *   GET  /telegram/activa  -> connecta el bot amb aquest Worker. S'obre un
 *                             sol cop al navegador, despres d'haver posat la
 *                             clau. Tambe posa el boto "Jocs" al xat privat
 *                             amb el bot i la llista d'ordres.
 *   POST /telegram         -> on Telegram envia el que s'escriu al bot
 *
 *   Al grup:  /aqui         avisa aqui dels records nous
 *             /prou         deixa d'avisar
 *             /records ram  la taula d'un joc;  /records  qui mana a cada joc
 *
 * La clau del bot (la que dona el @BotFather) va al tauler de Cloudflare com
 * a SECRET amb el nom TELEGRAM_TOKEN. MAI en aquest fitxer: aquest fitxer es
 * public al GitHub, i qui tingui la clau pot fer parlar el bot.
 */

// nomes s'accepten aquests jocs, amb el maxim que es pot fer a cadascun
const JOCS = {
  tetris:          9999999,
  comecocos:       9999999,
  space_invaders:   999999,
  asteroids:       9999999,
  breakout:             896,   // el maxim real del Breakout original
  missile_command: 9999999,
  galaxian:         999999,
  frogger:          999999,
  battlezone:      9999999,
  centipede:       9999999,
  pong:                9999,
  donkey_kong:      999999,
  crazy_climber:    999999,
  dig_dug:          999999,
  defender:        9999999,
  qbert:           9999999,
  tempest:         9999999,
  galaga:          9999999,
  pole_position:   9999999,
  moon_patrol:     9999999,
  track_field:     9999999,
  nibbler:         9999999,
  sindria:          999999,
  amunt:            999999,
  boles:              9999,
  balanca:          999999,
  xifres:             9999,
  ram:               99999,
  lunar_lander:      99999,
  garbuix:          999999,
  impremta:      999999999,
  gofra:             99999,   // les estrelles acumulades de totes les gofres del dia
  rotllana:          99999,   // el nivell mes alt que has acabat
  temple:            99999,
  abecedari:         99999,   // els encerts acumulats de totes les rodes del dia
  conquesta:          2200,   // partides lliures: 1.000 + 50 per cada ronda que sobra
  colles:            99999,   // les colles trobades, acumulades de totes les partides del dia
  botifarra:         99999,   // les partides lliures guanyades, acumulades
  poble:             99999,   // els pobles del dia endevinats, acumulats
  tresor:             1600,   // 16 proves de 75 (30 menys per pista) i fins a 400 pel temps
  escacs:           100000,   // punts acumulats guanyant la màquina (1, 3, 6 o 10 per partida)
  dames:            100000,   // igual que als Escacs
  penjat:            99999,   // les paraules del dia endevinades, acumulades
  caixa:             99999,   // les caixes del dia obertes, acumulades
  paraula:           99999,   // les paraules del dia endevinades, acumulades
  fils:              99999,   // els temes del dia resolts, acumulats
  lletres:           99999,   // els punts de Les Lletres del dia, acumulats
  milio:          50000000,   // la màquina del milió: els punts d'una partida
};

// Taules on cadascu surt una sola vegada, amb la seva millor puntuacio. A la
// Gofra la puntuacio son les estrelles acumulades i creix cada dia: sense
// aixo, la taula s'ompliria del mateix jugador amb 12, 15, 19 estrelles...
const UNA_PER_NOM = new Set(['gofra', 'rotllana', 'abecedari', 'colles', 'botifarra', 'poble', 'escacs', 'penjat', 'dames', 'caixa', 'paraula', 'fils', 'lletres']);

// Les partides del dia: una taula per a cada dia (/records/impremta_dia/2026-10-02).
// No surten a la llista de tots els jocs ni avisen per Telegram: el primer
// que hi juga cada mati ja seria el numero 1, i el grup s'ompliria d'avisos.
// Cada taula s'esborra sola al cap de seixanta dies.
const DIARIS = {
  impremta_dia:  999999999,
  gofra_dia:             5,   // les estrelles d'avui, de 0 a 5
  abecedari_dia:      2740,   // 25 encerts × 100 i, com a molt, els 240 segons
  abecedari_dificil_dia: 3100, // la dificil: 25 × 100 i, com a molt, els 600 segons
  conquesta_dia:      2200,
  colles_dia:          600,   // 100 per colla i, si les trobes totes, 50 per error que sobra
  trencaclosques_dia: 3599,   // 3.600 menys els segons que hi has tardat
  sopa_dia:           3599,   // igual: 3.600 menys els segons (i 30 per pista)
  botifarra_dia:      4608,   // els punts de la parella en 8 mans: com a molt 36 × 2 × 8 cada una
  poble_dia:          1000,   // 1.000 al primer intent... 500 al sise; si no, 400 menys els km
  penjat_dia:          800,   // 800 sense cap error i 100 menys per error; penjat, 0
  quadres_dia:        3599,   // el sudoku: 3.600 menys els segons (i 30 per error i 60 per pista)
  estel_dia:          3000,   // els punts de l'estel d'avui, que van pujant tot el dia
  caixa_dia:          1000,   // 1.000 al primer intent i 100 menys per cada intent de mes; si no s'obre, 0
  paraula_dia:         600,   // 600 al primer intent i 100 menys per cada intent de mes; si no l'endevines, 0
  fils_dia:           1000,   // 1.000 i 100 menys per cada pista pagada (com a molt en queden 100)
  xifres_dia:          950,   // el Xifres del dia: cinc rondes, com a molt 100 + 90 segons cadascuna
  lletres_dia:          90,   // cinc rondes: tants punts com lletres, i la de nou, 18
  encreuats_dia:      3599,   // els mots encreuats: 3.600 menys els segons (i 30 per pista)
};
const DIES_DIARI = 60;
// Partides del dia que es van jugant a estones tot el dia: els punts pugen i
// el joc els torna a enviar. Aquí no compta només la primera: es queda la
// millor de cada inicials.
const ACTUALITZA = new Set(['estel_dia']);
const TOP = 10;
// Els empats comparteixen la posició, com a l'esport: tres a 5 estrelles són
// tots tres primers, i el següent és el quart. L'usuari no ho veia lògic, que
// en una partida de tot el dia guanyés qui l'havia feta abans. rang[i] és la
// posició (0 = primer) de cada fila d'una llista ja ordenada.
function rangs(llista) {
  const r = [];
  llista.forEach((e, i) => r.push(i && e.p === llista[i - 1].p ? r[i - 1] : i));
  return r;
}
// A les taules del dia no es talla cap empat: si n'hi ha dotze a 5 estrelles,
// hi són tots dotze (si no, els dos de més només tindrien el punt d'haver-hi
// jugat).
const retallaDia = llista => llista.filter((e, i) => i < TOP || e.p === llista[TOP - 1].p);

// Per als missatges de Telegram: com es diu cada joc ("al Ram", "a les Boles")
// i quin fitxer s'obre per jugar-hi. Els identificadors no sempre coincideixen
// amb el nom del fitxer: l'Asteroids, per exemple.
const WEB = 'https://oscarbellosido.github.io/Jocs/';
const FITXA = {
  tetris:          ['Els Blocs', 'als Blocs', 'tetris.html'],
  comecocos:       ['Comecocos',       'al Comecocos',       'comecocos.html'],
  space_invaders:  ['Els Invasors', 'als Invasors', 'space_invaders.html'],
  asteroids:       ["Roques de l'Espai", "a les Roques de l'Espai", 'asteroid_belt_joc.html'],
  breakout:        ['El Trencamaons', 'al Trencamaons', 'breakout.html'],
  missile_command: ['Els Míssils', 'als Míssils', 'missile_command.html'],
  galaxian:        ["L'Esquadra", "a l'Esquadra", 'galaxian.html'],
  frogger:         ['La Granota', 'a la Granota', 'frogger.html'],
  battlezone:      ['Els Tancs', 'als Tancs', 'battlezone.html'],
  centipede:       ['El Centpeus', 'al Centpeus', 'centipede.html'],
  pong:            ['Les Raquetes', 'a les Raquetes', 'pong.html'],
  donkey_kong:     ['El Goril·la', 'al Goril·la', 'donkey_kong.html'],
  crazy_climber:   ["L'Escalador", "a l'Escalador", 'crazy_climber.html'],
  dig_dug:         ["L'Excavador", "a l'Excavador", 'dig_dug.html'],
  defender:        ["L'Escorta", "a l'Escorta", 'defender.html'],
  qbert:           ['La Piràmide', 'a la Piràmide', 'qbert.html'],
  tempest:         ['El Túnel', 'al Túnel', 'tempest.html'],
  galaga:          ["L'Eixam", "a l'Eixam", 'galaga.html'],
  pole_position:   ['La Cursa', 'a la Cursa', 'pole_position.html'],
  moon_patrol:     ['El Totterreny', 'al Totterreny', 'moon_patrol.html'],
  track_field:     ["L'Atletisme", "a l'Atletisme", 'track_field.html'],
  nibbler:         ['El Cuc', 'al Cuc', 'nibbler.html'],
  sindria:         ['Síndria',         'al Síndria',         'sindria.html'],
  amunt:           ['Amunt',           "a l'Amunt",          'amunt.html'],
  boles:           ['Boles',           'a les Boles',        'boles.html'],
  balanca:         ['Balança',         'a la Balança',       'balanca.html'],
  xifres:          ['Xifres',          'al Xifres',          'xifres.html'],
  ram:             ['El Ram',          'al Ram',             'ram.html'],
  lunar_lander:    ["L'Allunatge", "a l'Allunatge", 'lunar_lander.html'],
  garbuix:         ['Garbuix',         'al Garbuix',         'garbuix.html'],
  impremta:        ['La Impremta',     'a la Impremta',      'impremta.html'],
  gofra:           ['La Gofra',        'a la Gofra',         'gofra.html'],
  rotllana:        ['La Rotllana',     'a la Rotllana',      'rotllana.html'],
  temple:          ['El Temple',       'al Temple',          'temple.html'],
  abecedari:       ["L'Abecedari",     "a l'Abecedari",      'abecedari.html'],
  conquesta:       ['La Conquesta',    'a la Conquesta',     'conquesta.html'],
  colles:          ['Les Quatre Colles', 'a les Quatre Colles', 'colles.html'],
  botifarra:       ['La Botifarra',    'a la Botifarra',     'botifarra.html'],
  poble:           ['El Poble del Dia', 'al Poble del Dia',  'poble.html'],
  tresor:          ['El Tresor dels Templers', 'al Tresor dels Templers', 'tresor.html'],
  escacs:          ['Els Escacs', 'als Escacs', 'escacs.html'],
  dames:           ['Les Dames', 'a les Dames', 'dames.html'],
  penjat:          ['El Penjat', 'al Penjat', 'penjat.html'],
  caixa:           ['La Caixa Forta',  'a la Caixa Forta',   'caixa.html'],
  paraula:         ['La Paraula Amagada', 'a la Paraula Amagada', 'paraula.html'],
  fils:            ['Els Fils',        'als Fils',           'fils.html'],
  lletres:         ['Les Lletres',     'a Les Lletres',      'lletres.html'],
  milio:           ['La Màquina del Milió', 'a la Màquina del Milió', 'milio.html'],
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors },
  });

// ===== LA MEMÒRIA CURTA =====
// El pla gratuït del KV deixa 100.000 lectures al dia, i durant el concurs de
// Nadal se'n feien 50.000: cada portada que s'obria en llegia unes 130 (els
// rècords dels 58 jocs, la classificació i les comprovacions dels avisos), i
// tornant de cada joc es tornava a obrir. Ara el Worker recorda el que ha
// llegit mig minut (cada instància del Worker té la seva memòria, que no costa
// res), i només ho fan les consultes: el que s'escriu (una partida, un rècord)
// sempre llegeix el valor de debò, que si no podria trepitjar una partida
// d'algú altre. El que s'escriu des d'aquí es posa també a la memòria.
// Les proves posen MEMORIA: 0 per veure sempre el KV de debò.
const MEMORIA_MS = 30e3;
const memories = new WeakMap();
const ambMemoria = env => env.MEMORIA !== 0;
function memoria(env) { let m = memories.get(env.RECORDS); if (!m) memories.set(env.RECORDS, m = new Map()); return m; }
async function llegeixRecorda(env, clau) {
  if (!ambMemoria(env)) return env.RECORDS.get(clau);
  const m = memoria(env), e = m.get(clau), ara = Date.now();
  if (e && ara >= e.t && ara - e.t < MEMORIA_MS) return e.v;
  const v = await env.RECORDS.get(clau);
  m.set(clau, { v, t: ara });
  if (m.size > 2000) m.clear();       // que no creixi sense fi
  return v;
}
// escriu al KV i a la memòria
async function desa(env, clau, valor, opcions) {
  await env.RECORDS.put(clau, valor, opcions);
  if (ambMemoria(env)) memoria(env).set(clau, { v: valor, t: Date.now() });
}

// Les feines del dia (tancar la setmana, els avisos del bot): quin dia les ha
// fet cada instància.
const feinesFetes = new WeakMap();

// Els rècords de tots els jocs, junts en una sola clau (resum). La portada els
// demana sencers cada vegada que s'obre, i eren 58 lectures; ara n'és una.
// La portada només en mira el primer de cada joc: quan canvia qui mana (o els
// seus punts), s'hi posa la seva taula; la resta de canvis, a la propera hora. Si dues peticions alhora
// toquen jocs diferents se'n podria perdre un: per això es torna a fer sencer
// cada hora.
const HORA_RESUM = 3600e3;
async function refesResum(env) {
  const noms = Object.keys(JOCS);
  const llistes = await Promise.all(noms.map(n => llegir(env, n)));
  const jocs = {};
  noms.forEach((n, i) => { jocs[n] = llistes[i]; });
  await desa(env, 'resum', JSON.stringify({ t: Date.now(), jocs }));
  return jocs;
}
async function resum(env) {
  let r = null;
  try { r = JSON.parse(await llegeixRecorda(env, 'resum') || 'null'); } catch {}
  const ara = Date.now();
  if (!r || !r.jocs || !(ara >= r.t && ara - r.t < HORA_RESUM) || Object.keys(JOCS).some(n => !(n in r.jocs))) return refesResum(env);
  return r.jocs;
}
async function posaAlResum(env, joc, llista) {
  let r = null;
  try { r = JSON.parse(await env.RECORDS.get('resum') || 'null'); } catch {}
  if (!r || !r.jocs) return;          // ja es farà sencer la propera vegada que es demani
  r.jocs[joc] = llista;
  await desa(env, 'resum', JSON.stringify(r));
}

// recorda = true a les consultes; les que van a escriure llegeixen el de debò
async function llegir(env, joc, recorda = false) {
  const raw = recorda ? await llegeixRecorda(env, 'joc:' + joc) : await env.RECORDS.get('joc:' + joc);
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];   // si el valor s'ha corromput, val mes tornar a comencar
  }
}

function netejaNom(nom) {
  return String(nom == null ? '' : nom)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3) || 'AAA';
}

// ===== TELEGRAM =====

const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// 4320 -> "4.320", com s'escriu aqui
const xifra = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

async function telegram(env, metode, dades) {
  const r = await fetch('https://api.telegram.org/bot' + env.TELEGRAM_TOKEN + '/' + metode, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(dades),
  });
  return r.json().catch(() => ({}));
}

// La contrasenya que Telegram ens enviara a cada missatge, perque ningu mes
// pugui fer-se passar per Telegram. Surt de la clau del bot, aixi no cal
// guardar-ne una altra.
async function contrasenya(env) {
  const bytes = new TextEncoder().encode('jocs-records:' + env.TELEGRAM_TOKEN);
  const h = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
}

// Als jocs on el numero no son punts, que vol dir. A la Rotllana, «ha fet 37»
// no s'entendria: son 37 nivells.
const UNITAT = { rotllana: 'nivells', gofra: 'estrelles', abecedari: 'encerts', colles: 'colles', botifarra: 'partides guanyades', poble: 'pobles endevinats', escacs: 'punts', dames: 'punts', penjat: 'paraules endevinades', caixa: 'caixes obertes', paraula: 'paraules endevinades', fils: 'temes resolts', lletres: 'punts' };
const quant = (joc, p) => xifra(p) + (UNITAT[joc] ? ' ' + UNITAT[joc] : '');

// Quan algu passa a ser el numero 1 d'un joc, s'avisa el grup.
async function avisaRecord(env, joc, entrada, abans) {
  if (!env.TELEGRAM_TOKEN) return;
  const xat = await env.RECORDS.get('telegram:xat');
  if (!xat) return;
  const [nom, al, fitxer] = FITXA[joc] || [joc, 'a ' + joc, ''];
  const qui = '<b>' + esc(entrada.n) + '</b>', punts = '<b>' + quant(joc, entrada.p) + '</b>';
  let text;
  if (!abans) text = '🏆 Primer rècord ' + esc(al) + ': ' + qui + ' amb ' + punts;
  else if (abans.n === entrada.n)
    text = '🏆 ' + qui + ' millora el seu rècord ' + esc(al) + ': ' + punts + ' (abans ' + quant(joc, abans.p) + ')';
  else
    text = '🏆 ' + qui + ' ha fet ' + punts + ' ' + esc(al) + ' i passa davant de <b>' +
           esc(abans.n) + '</b> (' + quant(joc, abans.p) + ')';
  const dades = { chat_id: xat, text, parse_mode: 'HTML', disable_web_page_preview: true };
  if (fitxer) dades.reply_markup = { inline_keyboard: [[{ text: '🎮 Juga ' + al, url: WEB + fitxer }]] };
  await telegram(env, 'sendMessage', dades);
}

// "/records ram", "/records lunar", "/records@ElBot tetris": es busca el joc
// pel nom o pel principi del nom, sense fer cas d'accents ni majuscules.
const pla = t => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
// (i amb l'article o sense: «/records blocs» troba Els Blocs)
const senseArticle = nom => pla(String(nom).replace(/^(els|les|el|la|l')\s*/i, ''));
function trobaJoc(t) {
  const q = pla(t);
  if (!q) return null;
  const noms = id => [pla(id), pla(FITXA[id][0]), senseArticle(FITXA[id][0])];
  for (const id of Object.keys(JOCS)) if (noms(id).some(n => n === q)) return id;
  for (const id of Object.keys(JOCS)) if (noms(id).some(n => n.startsWith(q))) return id;
  return null;
}

async function taulaDe(env, joc) {
  const llista = await llegir(env, joc);
  const [nom] = FITXA[joc];
  if (!llista.length) return '🎮 <b>' + esc(nom) + '</b>\nEncara no hi ha cap rècord.';
  return '🎮 <b>' + esc(nom) + '</b>\n' +
    llista.map((e, i) => (i + 1 + '.').padEnd(4) + esc(e.n) + '  ' + xifra(e.p)).join('\n');
}

async function quiMana(env) {
  const noms = Object.keys(JOCS);
  const llistes = await Promise.all(noms.map(n => llegir(env, n)));
  const files = noms.map((n, i) => llistes[i][0]
    ? esc(FITXA[n][0]) + ': <b>' + esc(llistes[i][0].n) + '</b> ' + xifra(llistes[i][0].p) : null).filter(Boolean);
  if (!files.length) return 'Encara no hi ha cap rècord.';
  return '👑 <b>Qui mana a cada joc</b>\n' + files.join('\n');
}

// ===== QUI VA GUANYAR LA PARTIDA DEL DIA D'AHIR =====
// Cada mati, la primera vegada que algu obre qualsevol joc, el Worker mira la
// taula del dia d'ahir i avisa el grup del podi. No cal cap rellotge al
// Cloudflare: ho fa la primera peticio del dia. La marca es posa ABANS
// d'enviar, perque dues peticions alhora no l'avisin dues vegades.
// [nom, fitxer, com s'escriu la puntuacio]. A la Gofra son estrelles (de 0 a
// 5) i hi haura molts empats: comparteixen la posicio (rangs).
const encerts = p => Math.min(25, Math.floor(p / 100));
const estrelles = p => '★'.repeat(p) + '☆'.repeat(Math.max(0, 5 - p));
const ANUNCIA_DIARI = {
  impremta_dia: ['La Impremta', 'impremta.html', p => xifra(p) + ' punts'],
  gofra_dia:    ['La Gofra',    'gofra.html',    estrelles],
  // A l'Abecedari, 100 punts per encert i els segons que sobren. Els segons
  // nomes hi son si l'acabes sencera, o sigui que passat de 2.500 son 25.
  abecedari_dia: ["L'Abecedari", 'abecedari.html', p => encerts(p) + ' encerts (' + xifra(p) + ' punts)'],
  abecedari_dificil_dia: ["L'Abecedari difícil", 'abecedari.html', p => encerts(p) + ' encerts (' + xifra(p) + ' punts)'],
  // A Les Quatre Colles, 100 per colla; passat de 400 les has trobades totes
  // i la resta son els errors que et van sobrar (50 cadascun)
  colles_dia: ['Les Quatre Colles', 'colles.html', p => p >= 400
    ? 'les 4 colles ' + (p === 600 ? 'sense cap error' : 'i ' + (4 - (p - 400) / 50) + ((p - 400) / 50 === 3 ? ' error' : ' errors')) + ' (' + p + ' punts)'
    : Math.floor(p / 100) + (p < 200 ? ' colla' : ' colles') + ' de 4'],
  // Al Trencaclosques la puntuacio es 3.600 menys els segons: es diu el temps
  trencaclosques_dia: ['El Trencaclosques', 'trencaclosques.html', p => 'un temps de ' + temps(p)],
  sopa_dia: ['La Sopa de Lletres', 'sopa.html', p => 'un temps de ' + temps(p)],
  // Els Nou Quadres (el sudoku), igual: el temps, amb els errors i les pistes ja sumats
  quadres_dia: ['Els Nou Quadres', 'quadres.html', p => 'un temps de ' + temps(p)],
  // A la Botifarra, els punts que va fer la parella en les 8 mans del dia
  botifarra_dia: ['La Botifarra', 'botifarra.html', p => xifra(p) + ' punts en 8 mans'],
  // Al Poble del Dia, 1.000 punts al primer intent i 100 menys per cada
  // intent de mes; per sota de 500 no el va trobar, i son 400 menys els km
  // del que s'hi va quedar mes a prop
  poble_dia: ['El Poble del Dia', 'poble.html', p => p >= 500
    ? 'el poble al ' + ordinal(11 - p / 100) + ' intent'
    : 'el més a prop: a ' + (400 - p) + ' km (no el va trobar ningú)'],
  // Al Penjat, 800 punts sense cap error i 100 menys per cada error
  penjat_dia: ['El Penjat', 'penjat.html', p => (8 - p / 100) + ((8 - p / 100) === 1 ? ' error' : ' errors')],   // «la va guanyar ANA amb 0 errors»
  // A L'Estel, els punts que va arribar a fer en tot el dia
  estel_dia: ["L'Estel", 'estel.html', p => xifra(p) + ' punts'],
  // A La Caixa Forta, 1.000 punts al primer intent i 100 menys per cada intent de mes
  caixa_dia: ['La Caixa Forta', 'caixa.html', p => 'la combinació al ' + ordinal(11 - p / 100) + ' intent'],
  // A La Paraula Amagada, 600 punts al primer intent i 100 menys per cada intent de mes
  paraula_dia: ['La Paraula Amagada', 'paraula.html', p => p ? 'la paraula al ' + ordinal(7 - p / 100) + ' intent' : '0 punts (no la va endevinar ningú)'],
  // A Els Fils, 1.000 punts i 100 menys per cada pista que no s'ha guanyat
  fils_dia: ['Els Fils', 'fils.html', p => p >= 1000 ? 'sense pagar cap pista' : 'pagant ' + (1000 - p) / 100 + ((1000 - p) / 100 === 1 ? ' pista' : ' pistes')],
  // A Les Lletres, tants punts com lletres a cada ronda (la de nou, 18)
  lletres_dia: ['Les Lletres', 'lletres.html', p => p + ' punts'],
  encreuats_dia: ['Els Mots Encreuats', 'encreuats.html', p => 'un temps de ' + temps(p)],
  // Al Xifres del dia, cinc rondes: 100 punts i els segons que sobren per cada número encertat
  xifres_dia: ['El Xifres', 'xifres.html', p => p + ' punts'],
  conquesta_dia: ['La Conquesta', 'conquesta.html', p => xifra(p) + ' punts' + (p >= 1000 ? ' (va conquerir Catalunya a la ronda ' + (25 - (p - 1000) / 50) + ')' : '')],
};
const temps = p => { const s = 3600 - p; return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const ordinal = n => n + (n === 1 ? 'r' : n === 2 ? 'n' : n === 3 ? 'r' : n === 4 ? 't' : 'è');
const curt = (joc, p) => joc === 'gofra_dia' ? estrelles(p) : (joc === 'trencaclosques_dia' || joc === 'sopa_dia' || joc === 'quadres_dia' || joc === 'encreuats_dia') ? temps(p)
  : joc === 'poble_dia' ? (p >= 500 ? (11 - p / 100) + '/6' : '✗ ' + (400 - p) + ' km')
  : joc === 'penjat_dia' ? (8 - p / 100) + ' err.' : joc === 'caixa_dia' ? (11 - p / 100) + '/10'
  : joc === 'paraula_dia' ? (p ? (7 - p / 100) + '/6' : '✗')
  : joc === 'fils_dia' ? (p >= 1000 ? '0 💡' : (1000 - p) / 100 + ' 💡') : xifra(p);
// «a La Impremta», pero «al Trencaclosques», «al Poble del Dia» i «als Nou Quadres»
const aJoc = nom => nom.startsWith('El ') ? 'al ' + nom.slice(3) : nom.startsWith('Els ') ? 'als ' + nom.slice(4) : nom.startsWith("L'") ? "a l'" + nom.slice(2) : 'a ' + nom;
function diaMadrid(enrere = 0) {
  const d = new Date(Date.now() - enrere * 86400e3);
  try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(d); }
  catch { return d.toISOString().slice(0, 10); }
}
const MEDALLES = ['🥇', '🥈', '🥉'];
// Dues peticions que arriben alhora llegien totes dues que encara no s'havia
// avisat, i avisaven totes dues. La portada, en obrir-se, en fa tres de cop
// (la lliga, els rècords i la visita), i el grup rebia cada missatge del matí
// tres vegades. Apuntar-ho abans d'enviar no n'hi havia prou: les tres
// llegien abans que cap escrivís. Ara cada petició s'apunta amb un número
// seu, espera una mica i torna a mirar: només avisa la que ha quedat apuntada
// (la darrera que ha escrit), i les altres ho deixen córrer.
const ESPERA_RECLAMA = 1500;
async function reclama(env, marca, valor) {
  const ara = await env.RECORDS.get(marca);
  if (ara === valor || (ara && ara.startsWith(valor + '|'))) return false;
  const meu = valor + '|' + Math.random().toString(36).slice(2, 10);
  await env.RECORDS.put(marca, meu);
  await new Promise(r => setTimeout(r, env.ESPERA_RECLAMA ?? ESPERA_RECLAMA));
  return await env.RECORDS.get(marca) === meu;
}
async function anunciaAhir(env) {
  if (!env.TELEGRAM_TOKEN) return;
  const xat = await env.RECORDS.get('telegram:xat');
  if (!xat) return;
  const ahir = sumaDies(diaMadrid(0), -1);
  if (!await reclama(env, 'telegram:anunciat:ahir', ahir)) return;
  // Cloudflare talla la feina 30 segons després de respondre. Fent-ho tot joc
  // per joc (mirar si ja s'havia dit, apuntar-ho, llegir la taula i enviar-ho),
  // un matí amb el KV lent en feia 27, i amb les partides a mitges passava dels
  // 30: els últims podis no haurien sortit. Ara es llegeix tot alhora i s'apunta
  // tot alhora, i d'un en un només van els missatges, que surtin per ordre.
  const marca = joc => 'telegram:anunciat:' + joc;
  const podis = (await Promise.all(Object.keys(ANUNCIA_DIARI).map(async joc => {
    const [dit, llista] = await Promise.all([env.RECORDS.get(marca(joc)), llegir(env, joc + ':' + ahir)]);
    return dit !== ahir && llista.length ? { joc, llista } : null;
  }))).filter(Boolean);
  await Promise.all(podis.map(({ joc }) => env.RECORDS.put(marca(joc), ahir)));
  for (const { joc, llista } of podis) {
    const [nom, fitxer, forma] = ANUNCIA_DIARI[joc];
    // els empatats comparteixen la medalla
    const r = rangs(llista);
    const podi = llista.filter((e, i) => r[i] < 3).map((e, i) => MEDALLES[r[i]] + ' <b>' + esc(e.n) + '</b> ' + curt(joc, e.p)).join('\n');
    const primers = llista.filter((e, i) => r[i] === 0).map(e => '<b>' + esc(e.n) + '</b>');
    const text = '☀️ La <b>partida del dia</b> d\'ahir ' + esc(aJoc(nom)) +
      (primers.length === 1 ? ' la va guanyar ' + primers[0] + ' amb '
        : ' va acabar en empat: la van guanyar ' + primers.slice(0, -1).join(', ') + ' i ' + primers[primers.length - 1] + ', tots amb ') +
      forma(llista[0].p) + '.\n\n' + podi;
    // mig segon entre l'un i l'altre, com fins ara (Telegram no en vol gaires de
    // cop al mateix grup), i si un no pot sortir, els altres sí
    await Promise.all([
      telegram(env, 'sendMessage', { chat_id: xat, text, parse_mode: 'HTML', disable_web_page_preview: true,
        reply_markup: { inline_keyboard: [[{ text: '🎮 Juga la d\'avui', url: WEB + fitxer }]] } }).catch(() => {}),
      new Promise(r => setTimeout(r, (env.ESPERA_RECLAMA ?? ESPERA_RECLAMA) / 3)),
    ]);
  }
}

// ===== ELS JOCS NOUS =====
// L'usuari va demanar que, quan surti un joc nou, s'avisi. Quan es torna a
// enganxar el Worker amb un joc nou a les llistes, la primera visita fa que
// el bot ho digui al grup, amb un botó per anar-hi. Es compara amb els
// fitxers ja anunciats (telegram:jocs-anunciats). La primera vegada encara
// no hi ha aquesta llista: llavors es fa amb tots menys ESTRENES, que són els
// que van sortir abans que el bot sabés fer-ho i encara no s'han anunciat.
const ESTRENES = ['sopa.html', 'tresor.html'];
function totsElsJocs() {
  const m = new Map();
  for (const [nom, , fitxer] of Object.values(FITXA)) if (fitxer) m.set(fitxer, nom);
  for (const [nom, fitxer] of Object.values(ANUNCIA_DIARI)) if (!m.has(fitxer)) m.set(fitxer, nom);
  return m;
}
async function anunciaNous(env) {
  if (!env.TELEGRAM_TOKEN) return;
  const xat = await env.RECORDS.get('telegram:xat');
  if (!xat) return;                       // sense grup, s'espera: ja ho dirà quan n'hi hagi
  const tots = totsElsJocs(), vell = await env.RECORDS.get('telegram:jocs-anunciats');
  const fets = vell ? JSON.parse(vell) : [...tots.keys()].filter(f => !ESTRENES.includes(f));
  const nous = [...tots.keys()].filter(f => !fets.includes(f));
  if (!nous.length) { if (!vell) await env.RECORDS.put('telegram:jocs-anunciats', JSON.stringify(fets)); return; }
  // dues visites alhora no l'han d'anunciar dues vegades
  if (!await reclama(env, 'telegram:anunciat:nous', nous.join(','))) return;
  await env.RECORDS.put('telegram:jocs-anunciats', JSON.stringify([...fets, ...nous]));
  const noms = nous.map(f => '<b>' + esc(tots.get(f)) + '</b>');
  const llista = noms.length === 1 ? noms[0] : noms.slice(0, -1).join(', ') + ' i ' + noms[noms.length - 1];
  // Durant el concurs de Nadal, que ningú no es pensi que un joc nou hi compta
  // (l'usuari ho va demanar quan va sortir La Paraula Amagada)
  const avui = diaMadrid(0), concurs = NADAL.jocs.map(j => (ANUNCIA_DIARI[j] || [])[1]);
  const fora = avui >= NADAL.des && avui <= NADAL.fins && nous.some(f => !concurs.includes(f));
  const text = '🆕 ' + (nous.length === 1 ? 'Hi ha un <b>joc nou</b>' : 'Hi ha <b>jocs nous</b>') + ' a la col·lecció: ' + llista + '. Ja s\'hi pot jugar!' +
    (fora ? '\n🎄 ' + (nous.length === 1 ? 'No entra' : 'No entren') + ' al concurs de Nadal: el concurs segueix amb els seus sis jocs.' : '');
  await telegram(env, 'sendMessage', { chat_id: xat, text, parse_mode: 'HTML', disable_web_page_preview: true,
    reply_markup: { inline_keyboard: nous.map(f => [{ text: '🎮 ' + tots.get(f), url: WEB + f }]) } });
}

// ===== LA LLIGA DE LA SETMANA =====
// Cada partida del dia dona punts de lliga: el primer d'aquell dia en treu
// 10, el segon 8, i aixi fins a 1; qui l'ha jugada i no ha entrat als 10
// millors (ho diu 'jugat:'), 1 punt per haver-hi jugat. La setmana va de
// dilluns a diumenge (hora de Madrid), i es calcula de les taules del dia,
// que ja hi son: els jocs no han de fer res de nou. Cada dilluns, el primer
// que obre un joc fa que el bot anunciï al grup qui va guanyar la setmana.
const PUNTS_LLIGA = [10, 8, 6, 5, 4, 3, 2, 1, 1, 1];
// Les partides que compten: les deu d'ELS JOCS D'AVUI de la portada. L'usuari
// va voler que les que no hi surten (la Botifarra, L'Abecedari difícil, La
// Conquesta i La Caixa Forta) no comptessin per al concurs, i després hi va
// voler afegir L'Estel. Si se'n treu o se n'afegeix una a la portada, s'ha de
// canviar aquí (la prova ho mira).
const LLIGA = ['gofra_dia', 'impremta_dia', 'abecedari_dia', 'colles_dia', 'poble_dia',
  'trencaclosques_dia', 'sopa_dia', 'penjat_dia', 'quadres_dia', 'estel_dia'];
// Des del dilluns 28 de desembre del 2026, quan la lliga torna després del
// concurs de Nadal, hi compten quatre jocs més: Les Lletres, Els Mots
// Encreuats, La Paraula Amagada i el Xifres del dia. L'usuari ho va voler a
// partir d'aquella setmana, i no abans. Ha de ser un dilluns, que una setmana
// no es compti amb dues llistes. La portada en porta la mateixa data
// (LLIGA_NOUS).
const LLIGA_NOUS = { des: '2026-12-28', jocs: ['lletres_dia', 'encreuats_dia', 'paraula_dia', 'xifres_dia'] };
// totes les partides del dia de la lliga (les d'ELS JOCS D'AVUI)
const jocsDe = dia => dia >= LLIGA_NOUS.des ? LLIGA.concat(LLIGA_NOUS.jocs) : LLIGA;
// I des d'aquell mateix dia, cada dia només en compten 5, sortejades i iguals
// per a tothom (sorteigDe). Comptant-les totes guanyava qui jugava a tot, i
// comptant els 5 millors de cadascú, qui jugava millor a tot: amb les partides
// de l'1 al 21 de desembre, l'ASR guanyava clarament, i amb el sorteig, 45 de
// cada 100 vegades. L'usuari va voler el sorteig.
const lligaDe = dia => dia >= LLIGA_NOUS.des ? sorteigDe(dia) : LLIGA;
// ==SORTEIG== (la portada en porta una còpia exacta, i la prova les compara)
// Les 5 partides que compten cada dia. Es reparteixen per setmanes: cada dia
// agafa les que menys han sortit des del dilluns (a igualtat, a l'atzar amb
// la llavor LLIGA-<dia>), i així cada joc hi surt 2 o 3 cops a la setmana.
// Mai no surten les mateixes cinc dos dies seguits, tampoc de diumenge a
// dilluns. Si es toca, canvien les dels dies que vénen i les d'avui.
const SORTEIG_N = 5, SORTEIG = {};
function rngDe(t) {
  let h = 2166136261;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  h >>>= 0;
  return () => { h = h + 0x6D2B79F5 | 0; let x = Math.imul(h ^ h >>> 15, 1 | h); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
}
function sorteigDe(dia) {
  if (SORTEIG[dia]) return SORTEIG[dia];
  const mes = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400e3).toISOString().slice(0, 10);
  const dl = mes(dia, -((new Date(dia + 'T12:00:00Z').getUTCDay() + 6) % 7));
  const jocs = LLIGA.concat(LLIGA_NOUS.jocs).sort(), compte = {};
  jocs.forEach(j => { compte[j] = 0; });
  let abans = dl > LLIGA_NOUS.des ? sorteigDe(mes(dl, -1)).join() : '', tria = [];
  for (let d = dl; d <= dia; d = mes(d, 1)) {
    for (let i = 0; ; i++) {
      const r = rngDe('LLIGA-' + d + (i ? '-' + i : '')), k = {};
      jocs.forEach(j => { k[j] = r(); });
      tria = jocs.slice().sort((a, b) => compte[a] - compte[b] || k[a] - k[b]).slice(0, SORTEIG_N).sort();
      if (tria.join() !== abans) break;
    }
    tria.forEach(j => { compte[j]++; });
    abans = tria.join();
  }
  return SORTEIG[dia] = tria;
}
// ==FI SORTEIG==
const NOM_DIARI = joc => (ANUNCIA_DIARI[joc] || [joc])[0];
function sumaDies(dia, n) { return new Date(Date.parse(dia + 'T12:00:00Z') + n * 86400e3).toISOString().slice(0, 10); }
// el dilluns de la setmana d'aquest dia
function dillunsDe(dia) { return sumaDies(dia, -((new Date(dia + 'T12:00:00Z').getUTCDay() + 6) % 7)); }
// una partida del dia d'un dia: la taula (els 10 millors) i qui hi ha jugat
async function llegeixDia(env, joc, dia) {
  const clau = joc + ':' + dia;
  const [llista, jugatRaw] = await Promise.all([llegir(env, clau, true), llegeixRecorda(env, 'jugat:' + clau)]);
  return { joc, dia, llista, jugat: llegeixJugat(jugatRaw).n };
}
// Qui ha jugat la partida d'un dia i, al costat, el que fa falta per veure
// les trampes ({n: [inicials], v: [...]}). Abans eren dues claus (jugat: i
// vigila:) i cada partida gastava dues escriptures del KV en lloc d'una; les
// dels dies d'abans encara són una llista d'inicials sola. m: les inicials de
// qui la va deixar a mitges (vegeu recullMitges).
function llegeixJugat(raw) {
  let x = null;
  try { x = JSON.parse(raw || 'null'); } catch {}
  if (Array.isArray(x)) return { n: x, v: null, m: [] };
  return { n: x && Array.isArray(x.n) ? x.n : [], v: x && Array.isArray(x.v) ? x.v : [], m: x && Array.isArray(x.m) ? x.m : [] };
}
const desaJugat = (env, clau, { n, v, m }) => desa(env, 'jugat:' + clau, JSON.stringify(m && m.length ? { n, v, m } : { n, v }), { expirationTtl: DIES_DIARI * 86400 });
// jocs: una llista, o una funció que diu les de cada dia (lligaDe)
const llegeixDies = (env, dies, jocs) => Promise.all(dies.flatMap(dia => (typeof jocs === 'function' ? jocs(dia) : jocs).map(joc => llegeixDia(env, joc, dia))));
function diesEntre(des, fins) { const d = []; for (let x = des; x <= fins; x = sumaDies(x, 1)) d.push(x); return d; }
// els punts de lliga de cadascú: 10 al primer de cada partida, 8 al segon...
// (els que empaten s'emporten tots els de la posició més alta)
function suma(taules, punts = {}) {
  const apunta = (n, p, primer) => {
    const e = punts[n] || (punts[n] = { n, p: 0, partides: 0, primers: 0 });
    e.p += p; e.partides++; if (primer) e.primers++;
  };
  for (const f of resultats(taules)) apunta(f.n, f.p, f.primer);
  return punts;
}
// tots els resultats de lliga: de qui, de quin dia i de quina partida, i quants punts
function resultats(taules) {
  const out = [];
  for (const { joc, dia, llista, jugat } of taules) {
    const r = rangs(llista);
    llista.forEach((e, i) => out.push({ n: e.n, dia, joc, p: PUNTS_LLIGA[r[i]] || 1, primer: r[i] === 0, pos: r[i] + 1, punts: e.p }));
    for (const n of jugat) if (!llista.some(e => e.n === n)) out.push({ n, dia, joc, p: 1, primer: false, pos: 0 });
  }
  return out;
}
const ordena = punts => Object.values(punts).sort((a, b) => b.p - a.p || b.primers - a.primers || a.n.localeCompare(b.n));
// De les partides d'avui: qui guanya cadascuna (per a la portada) i, amb unes
// inicials, quines ja han fet, sigui des d'on sigui: la portada de
// l'ordinador deia PER FER a una Gofra feta al mobil.
function estatAvui(taules, nom) {
  const r = { avui: {} };
  // e: quants més hi ha empatats amb el primer (la portada diu «ANA +2»)
  for (const { joc, llista } of taules) r.avui[joc] = llista[0] ? { ...llista[0], e: llista.filter(x => x.p === llista[0].p).length - 1 } : null;
  if (nom) r.fets = taules.filter(({ llista, jugat }) => jugat.includes(nom) || llista.some(e => e.n === nom)).map(e => e.joc);
  return r;
}
// D'on surten els punts d'unes inicials, dia per dia i joc per joc. L'usuari
// ho va demanar quan algú li va dir que li havien restat un punt: no hi havia
// manera de saber d'on sortien. La portada ho ensenya tocant un nom de la
// classificació (GET /lliga/detall?nom=ABC). Es calcula igual que suma(): la
// posició compartida dels empats, i 1 punt per haver-hi jugat.
async function detall(env, avui, nom) {
  const mode = modeDe(avui);
  if (mode === 'previ') return { nom, mode, dies: [], total: 0 };
  const nadal = mode === 'nadal' || mode === 'final';
  const des = nadal ? NADAL.des : dillunsDe(avui), fins = mode === 'final' ? NADAL.fins : avui;
  const taules = await llegeixDies(env, diesEntre(des, fins), nadal ? NADAL.jocs : lligaDe);
  const dies = {};
  for (const f of resultats(taules)) {
    if (f.n !== nom) continue;
    const fila = { joc: NOM_DIARI(f.joc), pos: f.pos, p: f.p };
    if (f.pos) fila.res = curt(f.joc, f.punts);
    (dies[f.dia] = dies[f.dia] || []).push(fila);
  }
  const llista = Object.keys(dies).sort().map(dia => ({ dia, jocs: dies[dia], p: dies[dia].reduce((t, f) => t + f.p, 0) }));
  return { nom, mode: mode === 'lliga' ? 'lliga' : 'nadal', des, fins, dies: llista, total: llista.reduce((t, d) => t + d.p, 0) };
}
async function lliga(env, dilluns, fins, nom) {
  // de cada dia, les que compten; i d'avui, totes (qui guanya cadascuna, i quines has fet)
  const taules = await llegeixDies(env, diesEntre(dilluns, fins), lligaDe);
  const sorteig = fins >= LLIGA_NOUS.des;
  const resta = sorteig ? jocsDe(fins).filter(j => !lligaDe(fins).includes(j)) : [];
  const avui = taules.filter(t => t.dia === fins).concat(resta.length ? await llegeixDies(env, [fins], resta) : []);
  // compten: les 5 sortejades d'avui (la portada en fa el mateix càlcul)
  return { setmana: dilluns, fins, ...(sorteig ? { compten: lligaDe(fins) } : {}), classificacio: ordena(suma(taules)), ...estatAvui(avui, nom) };
}

// ===== EL CONCURS DE NADAL =====
// L'usuari el va voler de l'1 al 24 de desembre, amb sis jocs de paraules, i
// puntuat com la lliga: cada dia, a cada joc, el primer 10 punts, el segon 8...
// i 1 per haver-hi jugat. Mentre dura, la lliga de la setmana s'atura: el
// dilluns 30 de novembre (una setmana d'un dia) i del 25 al 27 de desembre
// (de divendres a diumenge) no compten per a res, i la lliga torna el dilluns
// 28. Tot va sol per la data: no cal tocar res el dia 1 ni el dia 25.
// El dia 25, la primera petició tanca el concurs (nadal:<any>:final, per
// sempre), el bot n'anuncia el podi i el guanyador s'emporta la copa de
// Nadal a les medalles. Per a l'any que ve, canviar les dates.
const NADAL = { any: 2026, des: '2026-12-01', fins: '2026-12-24',
  jocs: ['gofra_dia', 'abecedari_dia', 'colles_dia', 'sopa_dia', 'penjat_dia', 'estel_dia'] };
const PAUSA_LLIGA = { des: '2026-11-30', fins: '2026-12-27' };
const enPausa = dia => dia >= PAUSA_LLIGA.des && dia <= PAUSA_LLIGA.fins;
// 'lliga' (com sempre), 'previ' (el 30 de novembre), 'nadal' (de l'1 al 24) o 'final' (del 25 al 27)
const modeDe = dia => !enPausa(dia) ? 'lliga' : dia < NADAL.des ? 'previ' : dia <= NADAL.fins ? 'nadal' : 'final';
const CLAU_NADAL = 'nadal:' + NADAL.any;
async function llegeixFinal(env) {
  try { const f = JSON.parse(await llegeixRecorda(env, CLAU_NADAL + ':final') || 'null'); return f && Array.isArray(f.top) ? f : null; } catch { return null; }
}
// La classificació fins a un dia. Són fins a 24 dies × 6 jocs × 2 lectures, i
// la portada la demana cada vegada que s'obre: per això els dies que ja no
// poden canviar (el Worker accepta les del dia fins a 60 hores després) es
// desen sumats un cop al dia (nadal:<any>:suma), i només es llegeixen els
// tres últims.
async function classificaNadal(env, fins, avui) {
  const tall = sumaDies(avui, -3) < fins ? sumaDies(avui, -3) : fins;
  let punts = {};
  if (tall >= NADAL.des) {
    let cau = null;
    try { cau = JSON.parse(await llegeixRecorda(env, CLAU_NADAL + ':suma') || 'null'); } catch {}
    // v: 2 des que els empats comparteixen la posició (la suma desada
    // abans es va fer amb l'altra regla i s'ha de tornar a fer)
    if (cau && cau.v === 2 && cau.fins === tall && cau.punts) punts = cau.punts;
    else {
      punts = suma(await llegeixDies(env, diesEntre(NADAL.des, tall), NADAL.jocs));
      await desa(env, CLAU_NADAL + ':suma', JSON.stringify({ v: 2, fins: tall, punts }));
    }
  }
  const des = tall >= NADAL.des ? sumaDies(tall, 1) : NADAL.des;
  return ordena(suma(await llegeixDies(env, diesEntre(des, fins), NADAL.jocs), JSON.parse(JSON.stringify(punts))));
}
// el dia 25 (o el primer dia que algú hi entri després), es tanca per sempre
async function tancaNadal(env) {
  const avui = diaMadrid(0);
  if (avui <= NADAL.fins || await env.RECORDS.get(CLAU_NADAL + ':final')) return;
  const c = ordena(suma(await llegeixDies(env, diesEntre(NADAL.des, NADAL.fins), NADAL.jocs)));
  // sencera, i no només els 10 primers: la portada ensenya a cadascú on ha
  // quedat, i el dia de l'assaig ja n'hi havia 16 (el bot i /nadal en diuen 10)
  await env.RECORDS.put(CLAU_NADAL + ':final', JSON.stringify({ any: NADAL.any, top: c }));
}
// el que torna GET /lliga mentre dura la pausa
async function lligaNadal(env, avui, nom) {
  const mode = modeDe(avui);
  const jocsAvui = mode === 'nadal' ? NADAL.jocs : jocsDe(avui);
  const r = { mode, nadal: { des: NADAL.des, fins: NADAL.fins, dies: diesEntre(NADAL.des, NADAL.fins).length, torna: sumaDies(PAUSA_LLIGA.fins, 1) },
    ...estatAvui(await llegeixDies(env, [avui], jocsAvui), nom) };
  if (mode === 'previ') r.classificacio = [];
  else if (mode === 'nadal') { r.nadal.dia = diesEntre(NADAL.des, avui).length; r.classificacio = await classificaNadal(env, avui, avui); }
  else { const f = await llegeixFinal(env); r.classificacio = f ? f.top : await classificaNadal(env, NADAL.fins, avui); }
  return r;
}
function textNadal(mode, c, dia) {
  const llista = c.slice(0, 10).map((e, i) => (i + 1 + '.').padEnd(4) + esc(e.n) + '  ' + e.p + ' punts').join('\n');
  const regla = '\n\nCada dia, a cada joc (la Gofra, l\'Abecedari, les Quatre Colles, la Sopa de Lletres, el Penjat i l\'Estel): el primer 10 punts, el segon 8, el tercer 6... i 1 per haver-hi jugat. Si n\'hi ha d\'empatats, tots s\'emporten els mateixos punts.';
  if (mode === 'previ') return '🎄 Demà comença el <b>concurs de Nadal</b>, de l\'1 al 24 de desembre.' + regla + '\n\nMentre dura, la lliga de la setmana descansa.';
  if (mode === 'nadal') return '🎄 <b>El concurs de Nadal</b> (dia ' + dia + ' de 24)\n' + (c.length ? llista : 'Encara no hi ha jugat ningú.') + regla;
  return '🎄 <b>El concurs de Nadal</b>: la classificació final\n' + (c.length ? llista : 'No hi va jugar ningú.') +
    '\n\nLa lliga de la setmana torna el dilluns ' + Number(sumaDies(PAUSA_LLIGA.fins, 1).slice(8)) + '.';
}
async function anunciaNadal(env) {
  if (!env.TELEGRAM_TOKEN) return;
  const avui = diaMadrid(0);
  if (avui <= NADAL.fins || avui > sumaDies(NADAL.fins, 7)) return;
  const xat = await env.RECORDS.get('telegram:xat');
  if (!xat) return;
  const f = await llegeixFinal(env);
  if (!f || !f.top.length) return;
  if (!await reclama(env, 'telegram:anunciat:nadal', String(NADAL.any))) return;
  const g = f.top[0];
  // el podi i, a sota, fins al desè (l'usuari va voler veure els 10 primers)
  const podi = f.top.slice(0, 10).map((e, i) => (MEDALLES[i] || (i + 1 + '.').padEnd(4)) + ' <b>' + esc(e.n) + '</b> ' + e.p + ' punts').join('\n');
  const text = '🎄 El <b>concurs de Nadal</b> l\'ha guanyat <b>' + esc(g.n) + '</b> amb ' + g.p + ' punts' +
    (g.primers ? ' (' + g.primers + (g.primers === 1 ? ' partida guanyada' : ' partides guanyades') + ')' : '') + '! 🏆\n\n' + podi +
    '\n\nMoltes gràcies a tothom per jugar-hi, i bon Nadal! La copa de Nadal 🎄 queda apuntada a les medalles de sempre. ' +
    'La lliga de la setmana torna el dilluns ' + Number(sumaDies(PAUSA_LLIGA.fins, 1).slice(8)) + '.';
  await telegram(env, 'sendMessage', { chat_id: xat, text, parse_mode: 'HTML', disable_web_page_preview: true,
    reply_markup: { inline_keyboard: [[{ text: '🎮 Els jocs', url: WEB }]] } });
}
// El dia 25, després del guanyador del concurs, el bot explica al grup com
// serà la lliga de la setmana que torna el dilluns 28 (l'usuari ho va voler
// aquell dia, i no només el 28). Si el 25 no hi entra ningú, el 26 o el 27.
async function anunciaLligaPrevia(env) {
  if (!env.TELEGRAM_TOKEN) return;
  const avui = diaMadrid(0);
  if (avui <= NADAL.fins || avui >= LLIGA_NOUS.des) return;
  const xat = await env.RECORDS.get('telegram:xat');
  if (!xat) return;
  if (!await reclama(env, 'telegram:anunciat:lliga-previa', LLIGA_NOUS.des)) return;
  const nous = LLIGA_NOUS.jocs.map(j => '<b>' + esc(NOM_DIARI(j)) + '</b>');
  const n = LLIGA.length + LLIGA_NOUS.jocs.length;
  const text = '📣 <b>Com serà la lliga de la setmana, que torna el dilluns ' + Number(LLIGA_NOUS.des.slice(8)) + '</b>\n\n' +
    '• Hi entren ' + nous.length + ' jocs més: ' + nous.slice(0, -1).join(', ') + ' i ' + nous.at(-1) + '. En total, ' + n + '.\n' +
    '• <b>Cada dia, un sorteig en tria ' + SORTEIG_N + ' que compten</b>, els mateixos per a tothom. Cada joc hi surt 2 o 3 cops a la setmana. Els altres es poden jugar igual, però aquell dia no sumen.\n' +
    '• Els ' + SORTEIG_N + ' que compten surten a dalt de la portada, a ELS JOCS D\'AVUI, amb el rètol 🏆 LLIGA, i cada matí el bot ho dirà aquí.\n' +
    '• A cada joc que compta, el primer s\'emporta 10 punts, el segon 8, el tercer 6, i després 5, 4, 3, 2, 1, 1 i 1. Qui hi juga sense entrar als 10 primers, 1 punt. Els empatats, els mateixos punts.\n' +
    '• La setmana va de dilluns a diumenge, i cada dilluns el bot diu qui l\'ha guanyada.\n\n' +
    '🎲 El dilluns ' + Number(LLIGA_NOUS.des.slice(8)) + ' compten: ' + lligaDe(LLIGA_NOUS.des).map(j => esc(NOM_DIARI(j))).join(', ') + '.';
  await telegram(env, 'sendMessage', { chat_id: xat, text, parse_mode: 'HTML', disable_web_page_preview: true,
    reply_markup: { inline_keyboard: [[{ text: '🎮 Els jocs', url: WEB }]] } });
}
// ===== LA CÒPIA DE SEGURETAT =====
// Els rècords, les partides del dia, el palmarès, el concurs de Nadal i el xat
// només eren al KV de Cloudflare: si un dia s'esborraven, no hi havia manera
// de tornar-los. Cada nit, una feina de GitHub (.github/workflows/copia.yml,
// scripts/copia-records.mjs) els demana aquí i els desa a la branca «copies»
// del repositori. Es demanen de tros en tros (`quines` és el començament de
// les claus, `cursor` on es va quedar l'anterior), que cada petició no pot
// fer més d'un miler d'operacions al KV. No hi surt res que no sigui ja
// públic: de qui ha jugat cada partida, només les inicials (el que serveix
// per a les trampes, el mòbil i la connexió, es queda al KV), i res de les
// visites ni del bot.
const COPIA = ['joc:', 'jugat:', 'lliga:', 'nadal:', 'xat'];
const TROS_COPIA = 300;
async function trosCopia(env, quines, cursor) {
  if (!COPIA.includes(quines)) return { quines: COPIA };
  const r = await env.RECORDS.list({ prefix: quines, cursor: cursor || undefined, limit: TROS_COPIA });
  const claus = {};
  await Promise.all(r.keys.filter(k => quines !== 'xat' || k.name === 'xat').map(async k => {
    let v = await env.RECORDS.get(k.name);
    if (v == null) return;
    if (quines === 'jugat:') v = JSON.stringify(llegeixJugat(v).n);
    claus[k.name] = k.expiration ? { v, fi: k.expiration } : { v };
  }));
  return { claus, cursor: r.list_complete ? null : r.cursor || null };
}

// ===== LES MEDALLES DE SEMPRE =====
// Cada dilluns es tanca la setmana passada i el podi s'apunta per sempre al
// palmares (`lliga:palmares`): la copa al primer, la plata i el bronze als
// altres dos. Es fa amb o sense bot, a la primera peticio del dia, i una
// setmana cada vegada (si en falta mes d'una, la seguent peticio fa la
// seguent), que cada setmana son fins a 140 lectures. La primera que compta
// es la del 26 d'octubre del 2026, la que el bot ja va anunciar.
const PRIMERA_SETMANA = '2026-10-26';
async function llegirPalmares(env) {
  let llista = [];
  try { llista = JSON.parse(await llegeixRecorda(env, 'lliga:palmares') || '[]'); } catch {}
  if (!Array.isArray(llista)) llista = [];
  // si dues peticions alhora han tancat la mateixa setmana, una sola vegada
  const vistes = new Set();
  return llista.filter(e => e && e.s && !vistes.has(e.s) && vistes.add(e.s)).sort((a, b) => a.s < b.s ? -1 : 1);
}
async function tancaSetmana(env) {
  const passada = sumaDies(dillunsDe(diaMadrid(0)), -7);
  const llista = await llegirPalmares(env);
  const ultima = llista.length ? llista[llista.length - 1].s : sumaDies(PRIMERA_SETMANA, -7);
  if (ultima >= passada) return;
  const s = sumaDies(ultima, 7);
  // les setmanes del concurs de Nadal no tenen lliga: es tanquen sense podi
  if (enPausa(s)) llista.push({ s, podi: [], pausa: true });
  else {
    const l = await lliga(env, s, sumaDies(s, 6));
    llista.push({ s, podi: l.classificacio.slice(0, 3).map(e => ({ n: e.n, p: e.p })) });
  }
  await desa(env, 'lliga:palmares', JSON.stringify(llista));
}
// el palmares de cadascu: copes (primer), plates i bronzes
// i, a davant de tot, les copes de Nadal (nadals: els concursos tancats)
function medalles(llista, nadals = []) {
  const m = {};
  const de = n => m[n] || (m[n] = { n, nadals: 0, copes: 0, plates: 0, bronzes: 0 });
  for (const { podi } of llista) (podi || []).forEach((e, i) => { de(e.n)[['copes', 'plates', 'bronzes'][i]]++; });
  for (const f of nadals) if (f && f.top && f.top[0]) de(f.top[0].n).nadals++;
  return Object.values(m).sort((a, b) => b.nadals - a.nadals || b.copes - a.copes || b.plates - a.plates || b.bronzes - a.bronzes || a.n.localeCompare(b.n));
}
const medallesDe = async env => medalles(await llegirPalmares(env), [await llegeixFinal(env)].filter(Boolean));
const textMedalles = t => [t.nadals && '🎄' + t.nadals, t.copes && '🏆' + t.copes, t.plates && '🥈' + t.plates, t.bronzes && '🥉' + t.bronzes].filter(Boolean).join(' ');

async function anunciaLliga(env) {
  if (!env.TELEGRAM_TOKEN) return;
  const xat = await env.RECORDS.get('telegram:xat');
  if (!xat) return;
  const passada = sumaDies(dillunsDe(diaMadrid(0)), -7);
  if (enPausa(passada)) return;           // les setmanes del concurs de Nadal no tenen lliga
  const marca = 'telegram:anunciat:lliga';
  if (!await reclama(env, marca, passada)) return;
  const l = await lliga(env, passada, sumaDies(passada, 6));
  if (!l.classificacio.length) return;
  const g = l.classificacio[0];
  const podi = l.classificacio.slice(0, 3).map((e, i) => MEDALLES[i] + ' <b>' + esc(e.n) + '</b> ' + e.p + ' punts').join('\n');
  const meu = (await medallesDe(env)).find(t => t.n === g.n);
  const copes = meu && meu.copes > 1 ? '\n\n🏆 És la seva copa número ' + meu.copes + '.' : '';
  const text = '🏆 La <b>lliga de la setmana</b> la guanya <b>' + esc(g.n) + '</b> amb ' + g.p + ' punts' +
    (g.primers ? ' (' + g.primers + (g.primers === 1 ? ' partida del dia guanyada' : ' partides del dia guanyades') + ')' : '') + '.\n\n' + podi +
    copes + '\n\nAvui en comença una de nova, i tothom torna a començar de zero.';
  await telegram(env, 'sendMessage', { chat_id: xat, text, parse_mode: 'HTML', disable_web_page_preview: true,
    reply_markup: { inline_keyboard: [[{ text: '🎮 Els jocs d\'avui', url: WEB }]] } });
}
// El dia que la lliga torna amb els quatre jocs nous, el bot ho diu al grup una
// vegada (si aquell dia no hi entra ningú, durant la setmana).
async function anunciaLligaNous(env) {
  if (!env.TELEGRAM_TOKEN) return;
  const avui = diaMadrid(0);
  if (avui < LLIGA_NOUS.des || avui > sumaDies(LLIGA_NOUS.des, 6)) return;
  const xat = await env.RECORDS.get('telegram:xat');
  if (!xat) return;
  if (!await reclama(env, 'telegram:anunciat:lliga-nous', LLIGA_NOUS.des)) return;
  const jocs = LLIGA_NOUS.jocs.map(j => ANUNCIA_DIARI[j]);
  const n = LLIGA.length + LLIGA_NOUS.jocs.length;
  const noms = jocs.map(j => '<b>' + esc(j[0]) + '</b>');
  const text = '🏆 <b>Torna la lliga de la setmana!</b> Tothom comença de zero.\n\nI a partir d\'avui hi entren ' + jocs.length + ' jocs més: ' +
    noms.slice(0, -1).join(', ') + ' i ' + noms.at(-1) + '. Ara són ' + n + ' jocs.\n\n' +
    '<b>I una regla nova</b>: cada dia, un sorteig tria <b>' + SORTEIG_N + ' jocs que compten</b>, els mateixos per a tothom. A la portada surten a ELS JOCS D\'AVUI, i cada matí el bot diu quins són. A cadascun, el primer s\'emporta 10 punts, el segon 8, el tercer 6... i 1 per haver-hi jugat.\n\n' +
    'Si en deixes una a mitges, l\'endemà hi compten els punts que portaves, als jocs que en van sumant (La Impremta, El Xifres, Les Lletres...).\n\n' +
    textSorteig(avui);
  await telegram(env, 'sendMessage', { chat_id: xat, text, parse_mode: 'HTML', disable_web_page_preview: true,
    reply_markup: { inline_keyboard: botonsSorteig(avui) } });
}
// Cada matí, el bot diu al grup quins 5 jocs compten avui (el dia 28 ja ho
// diu l'anunci de la lliga nova).
const textSorteig = dia => '🎲 <b>Avui compten per a la lliga</b>:\n' + lligaDe(dia).map(j => '• ' + esc(NOM_DIARI(j))).join('\n');
const botonsSorteig = dia => lligaDe(dia).map(j => [{ text: '🎮 ' + NOM_DIARI(j), url: WEB + ANUNCIA_DIARI[j][1] }]);
async function anunciaSorteig(env) {
  if (!env.TELEGRAM_TOKEN) return;
  const avui = diaMadrid(0);
  if (avui <= LLIGA_NOUS.des || modeDe(avui) !== 'lliga') return;
  const xat = await env.RECORDS.get('telegram:xat');
  if (!xat) return;
  if (!await reclama(env, 'telegram:anunciat:sorteig', avui)) return;
  await telegram(env, 'sendMessage', { chat_id: xat, text: textSorteig(avui), parse_mode: 'HTML', disable_web_page_preview: true,
    reply_markup: { inline_keyboard: botonsSorteig(avui) } });
}
function textLliga(l) {
  if (!l.classificacio.length) return '🏆 <b>La lliga de la setmana</b> comença de zero: encara no hi té punts ningú.' + (l.compten ? '\n\n' + textSorteig(l.fins) : '');
  return '🏆 <b>La lliga de la setmana</b> (des del dilluns ' + Number(l.setmana.slice(8)) + ')\n' +
    l.classificacio.slice(0, 10).map((e, i) => (i + 1 + '.').padEnd(4) + esc(e.n) + '  ' + e.p + ' punts').join('\n') +
    '\n\nCada partida del dia que compta: el primer 10 punts, el segon 8, el tercer 6... i 1 per haver-hi jugat. Si n\'hi ha d\'empatats, tots s\'emporten els mateixos punts.' +
    (l.compten ? '\n\n' + textSorteig(l.fins) : '');
}

// ---- QUANTA GENT HI JUGA (/visites) ----
// L'usuari va demanar saber quanta gent entra als jocs. Cada aparell (mobil,
// ordinador, l'app instal.lada, Telegram per dins) te un numero a l'atzar que
// no diu qui es; quan obre un joc per primer cop en un dia, el records.js ho
// envia aqui (POST /visita, {a: aparell, j: 'tetris'}). Es desa UNA clau per
// aparell i dia, visita:<dia>:<aparell>, amb els jocs a les metadades: aixi,
// per comptar, n'hi ha prou de llistar les claus (list torna les metadades)
// sense llegir-les una per una. El KV gratuit deixa 1.000 escriptures al dia
// i els records tambe en gasten: per aixo nomes s'escriu el primer cop de
// cada joc, cada dia, a cada aparell. Es guarden 60 dies.
const DIES_VISITES = 60;
async function apuntaVisita(request, env) {
  let cos;
  try { cos = await request.json(); } catch { return json({ error: 'cos invalid' }, 400); }
  const a = String(cos.a || ''), j = String(cos.j || '');
  if (!/^[a-z0-9]{8,24}$/.test(a)) return json({ error: 'aparell invalid' }, 400);
  const bo = x => x === 'index' || totsElsJocs().has(x + '.html');
  if (!bo(j)) return json({ error: 'joc desconegut' }, 400);
  // el records.js nou n'envia uns quants de cop (js), que són una sola escriptura
  const nous = [j, ...(Array.isArray(cos.js) ? cos.js.slice(0, 60).map(String).filter(bo) : [])];
  if (!env.RECORDS.getWithMetadata || !env.RECORDS.list) return json({ ok: true });
  const clau = 'visita:' + diaMadrid(0) + ':' + a;
  const ara = await env.RECORDS.getWithMetadata(clau);
  const jocs = (ara && ara.metadata && Array.isArray(ara.metadata.j)) ? ara.metadata.j : [];
  const afegir = [...new Set(nous)].filter(x => !jocs.includes(x));
  if (!afegir.length) return json({ ok: true });
  jocs.push(...afegir);
  await env.RECORDS.put(clau, '', { metadata: { j: jocs.slice(0, 60) }, expirationTtl: DIES_VISITES * 86400 });
  return json({ ok: true });
}
// tots els aparells d'un dia: [[aparell, [jocs]], ...]
async function visitesDe(env, dia) {
  const out = [], prefix = 'visita:' + dia + ':';
  let cursor;
  for (let i = 0; i < 10; i++) {
    const r = await env.RECORDS.list({ prefix, cursor });
    for (const k of r.keys) out.push([k.name.slice(prefix.length), (k.metadata && k.metadata.j) || []]);
    if (r.list_complete || !r.cursor) break;
    cursor = r.cursor;
  }
  return out;
}
async function textVisites(env) {
  if (!env.RECORDS.list) return 'Encara no es compten les visites.';
  const dies = [];
  for (let i = 0; i < 7; i++) dies.push([diaMadrid(i), await visitesDe(env, diaMadrid(i))]);
  const setmana = new Set(), perJoc = new Map(), noms = totsElsJocs();
  for (const [, v] of dies) for (const [a, jocs] of v) {
    setmana.add(a);
    for (const j of jocs) if (j !== 'index') { if (!perJoc.has(j)) perJoc.set(j, new Set()); perJoc.get(j).add(a); }
  }
  const gent = n => n + (n === 1 ? ' persona' : ' persones');
  const nomDia = d => new Intl.DateTimeFormat('ca', { weekday: 'long', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z'));
  const top = [...perJoc].map(([j, s]) => [noms.get(j + '.html') || j, s.size]).sort((x, y) => y[1] - x[1]).slice(0, 8);
  return '👥 <b>Quanta gent hi juga</b>\n\n' +
    'Avui: <b>' + gent(dies[0][1].length) + '</b>\n' +
    'Ahir: ' + gent(dies[1][1].length) + '\n' +
    dies.slice(2).map(([d, v]) => nomDia(d) + ' ' + Number(d.slice(8)) + ': ' + gent(v.length)).join('\n') + '\n\n' +
    'En els últims 7 dies: <b>' + gent(setmana.size) + ' diferents</b>' +
    (top.length ? '\n\n🎮 <b>Els més jugats</b> (7 dies, quanta gent hi ha entrat)\n' +
      top.map(([n, k], i) => (i + 1 + '.').padEnd(4) + esc(n) + '  ' + k).join('\n') : '') +
    '\n\nCada mòbil o ordinador compta com una persona (l\'app instal·lada, el navegador i Telegram per dins compten a part). No es guarda qui és ningú.';
}

const AJUDA =
  'Sóc el bot dels Jocs. 🎮\n\n' +
  '/aqui — avisaré en aquest xat quan algú faci un rècord nou\n' +
  '/prou — deixaré d\'avisar\n' +
  '/records — qui mana a cada joc\n' +
  '/records ram — la taula d\'un joc\n' +
  '/lliga — la classificació de la setmana\n' +
  '/nadal — com va el concurs de Nadal (de l\'1 al 24 de desembre)\n' +
  '/visites — quanta gent hi juga, avui i aquesta setmana\n' +
  '/avui — com van totes les partides del dia\n\n' +
  'Al xat privat amb mi, el botó «Jocs» obre tota la col·lecció.';

async function ordre(env, msg) {
  const text = (msg.text || '').trim();
  if (!text.startsWith('/')) return;
  // a un grup, les ordres arriben com "/records@NomDelBot ram"
  const [cap, ...resta] = text.split(/\s+/);
  const o = cap.slice(1).split('@')[0].toLowerCase();
  const xat = msg.chat.id;
  const respon = (t) => telegram(env, 'sendMessage', { chat_id: xat, text: t, parse_mode: 'HTML', disable_web_page_preview: true });

  if (o === 'start' || o === 'ajuda' || o === 'help') return respon(AJUDA);
  if (o === 'aqui') {
    await env.RECORDS.put('telegram:xat', String(xat));
    return respon('D\'acord: a partir d\'ara avisaré aquí cada vegada que algú passi a ser el número 1 d\'un joc. 🏆');
  }
  if (o === 'prou') {
    const ara = await env.RECORDS.get('telegram:xat');
    if (ara !== String(xat)) return respon('Aquí no estava avisant de res.');
    await env.RECORDS.delete('telegram:xat');
    return respon('Fet: ja no avisaré dels rècords. Per tornar-hi, /aqui.');
  }
  if (o === 'avui') {
    const avui = diaMadrid(0), parts = [];
    for (const [joc, [nom]] of Object.entries(ANUNCIA_DIARI)) {
      const llista = await llegir(env, joc + ':' + avui);
      parts.push('☀️ <b>' + esc(nom) + '</b>\n' + (llista.length
        ? (r => llista.map((e, i) => (r[i] + 1 + '.').padEnd(4) + esc(e.n) + '  ' + curt(joc, e.p)).join('\n'))(rangs(llista))
        : 'encara no l\'ha acabada ningú'));
    }
    return respon('Les partides del dia, com van avui:\n\n' + parts.join('\n\n'));
  }
  if (o === 'visites') return respon(await textVisites(env));
  if (o === 'xat') {
    // nomes en privat, i nomes a qui porta el concurs (el mateix de /trampes)
    if (msg.chat.type !== 'private') return respon('Això només es fa en privat amb el bot.');
    const vigilant = await env.RECORDS.get('telegram:vigilant');
    if (vigilant && vigilant !== String(xat)) return respon('Això només ho pot fer qui porta el concurs.');
    if (!vigilant) await env.RECORDS.put('telegram:vigilant', String(xat));
    if (/^esborra$/i.test(resta[0] || '')) {
      const id = parseInt(resta[1], 10), x = await llegeixXat(env, false), abans = x.m.length;
      x.m = x.m.filter(e => e.i !== id);
      if (x.m.length === abans) return respon('No hi ha cap missatge amb el número ' + esc(String(resta[1] || '')) + '.');
      await desa(env, 'xat', JSON.stringify(x));
      return respon('Fet: el missatge ' + id + ' ja no hi és.\n\n' + await textXat(env));
    }
    return respon(await textXat(env));
  }
  // /trampes_ahir: tot junt, que Telegram deixi tocar-lo sencer. Escrivint
  // «/trampes ahir», tocar-lo només enviava «/trampes» i sortien les d'avui
  // (ho va veure l'usuari). I tot el concurs (/trampes_concurs), la setmana
  // (/trampes_setmana) i, escrivint-ho, un dia (/trampes 14) o una persona
  // (/trampes ABC).
  if (/^trampes(_ahir|_concurs|_setmana)?$/.test(o)) {
    // nomes en privat, i nomes a qui porta el concurs: el primer que ho demana
    if (msg.chat.type !== 'private') return respon('Això només ho explico en privat. 🤫');
    const vigilant = await env.RECORDS.get('telegram:vigilant');
    if (vigilant && vigilant !== String(xat)) return respon('Això només ho pot veure qui porta el concurs.');
    if (!vigilant) await env.RECORDS.put('telegram:vigilant', String(xat));
    const arg = resta[0] || '';
    let text;
    if (o === 'trampes_concurs' || o === 'trampes_setmana') text = await textPistes(env, o.slice(8));
    else if (o === 'trampes_ahir' || /^ahir$/i.test(arg)) text = await textTrampes(env, diaMadrid(1));
    else if (/^\d{1,2}$|^\d{4}-\d{2}-\d{2}$/.test(arg)) {
      const d = diaTrampes(arg);
      text = d ? await textTrampes(env, d) : 'Aquest dia no el sé trobar. Escriu el número del dia (/trampes 14) o la data sencera (/trampes 2026-12-14).';
    }
    else if (/^[a-z0-9]{1,3}$/i.test(arg)) text = await textPersona(env, netejaNom(arg));
    else text = await textTrampes(env, diaMadrid(0));
    let r;
    for (const t of trossos((vigilant ? '' : 'A partir d\'ara, això només t\'ho diré a tu.\n\n') + text)) r = await respon(t);
    return r;
  }
  if (o === 'nadal' || (o === 'lliga' && modeDe(diaMadrid(0)) !== 'lliga')) {
    const avui = diaMadrid(0), mode = modeDe(avui);
    if (mode !== 'lliga') {
      const l = await lligaNadal(env, avui);
      return respon(textNadal(mode, l.classificacio, l.nadal.dia));
    }
    const f = await llegeixFinal(env);
    return respon(f ? textNadal('final', f.top).replace(/\n\nLa lliga de la setmana torna[^]*$/, '')
      : '🎄 El concurs de Nadal serà de l\'1 al 24 de desembre, amb la Gofra, l\'Abecedari, les Quatre Colles, la Sopa de Lletres, el Penjat i l\'Estel.');
  }
  if (o === 'lliga') {
    const avui = diaMadrid(0);
    const pal = await medallesDe(env);
    return respon(textLliga(await lliga(env, dillunsDe(avui), avui)) + (pal.length
      ? '\n\n🏆 <b>Les medalles de sempre</b>\n' + pal.slice(0, 10).map(t => esc(t.n) + '  ' + textMedalles(t)).join('\n') : ''));
  }
  if (o === 'records' || o === 'rècords') {
    if (!resta.length) return respon(await quiMana(env));
    const joc = trobaJoc(resta.join(' '));
    if (!joc) return respon('No sé quin joc és «' + esc(resta.join(' ')) + '». Prova amb el nom, per exemple /records tetris.');
    return respon(await taulaDe(env, joc));
  }
}

async function activa(env, origen) {
  const pagina = (titol, cos) => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
    '<body style="font:17px sans-serif;max-width:34em;margin:2em auto;padding:0 1em;line-height:1.5">' +
    '<h2>' + titol + '</h2>' + cos, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  if (!env.TELEGRAM_TOKEN)
    return pagina('Falta la clau del bot',
      '<p>Al tauler de Cloudflare, en aquest Worker, posa la clau que et va donar el @BotFather com a ' +
      '<b>secret</b> amb el nom <b>TELEGRAM_TOKEN</b>, i torna a obrir aquesta pàgina.</p>');
  const jo = await telegram(env, 'getMe', {});
  if (!jo.ok) return pagina('La clau no funciona',
    '<p>Telegram diu que la clau no és bona. Comprova que l\'has copiada sencera, sense espais.</p>');
  const r = await telegram(env, 'setWebhook', {
    url: origen + '/telegram', secret_token: await contrasenya(env),
    allowed_updates: ['message'], drop_pending_updates: true,
  });
  await telegram(env, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Jocs', web_app: { url: WEB } } });
  await telegram(env, 'setMyCommands', { commands: [
    { command: 'records', description: 'qui mana a cada joc, o la taula d\'un joc' },
    { command: 'avui', description: 'com van les partides del dia' },
    { command: 'lliga', description: 'la classificació de la setmana' },
    { command: 'nadal', description: 'com va el concurs de Nadal' },
    { command: 'visites', description: 'quanta gent hi juga' },
    { command: 'aqui', description: 'avisa en aquest xat dels rècords nous' },
    { command: 'prou', description: 'deixa d\'avisar' },
    { command: 'ajuda', description: 'què sé fer' },
  ]});
  if (!r.ok) return pagina('No s\'ha pogut connectar', '<p>Telegram ha dit: ' + esc(r.description || 'error') + '</p>');
  const nom = esc(jo.result.username);
  return pagina('Fet! 🎉',
    '<p>El bot <b>@' + nom + '</b> ja està connectat.</p><ol>' +
    '<li>Afegeix-lo al grup dels amics.</li>' +
    '<li>Al grup, escriu <b>/aqui</b>. Respondrà que a partir d\'ara avisarà allà.</li>' +
    '<li>Al xat privat amb el bot hi ha el botó <b>Jocs</b>, que obre tota la col·lecció dins de Telegram.</li></ol>');
}

// ---- el xat de la portada ----
// L'usuari el va voler a sota de la classificació, per sempre: cadascú hi
// escriu el que vol amb les seves inicials. Tots els missatges van junts en
// una sola clau (xat: els últims 100 i quants se n'han escrit avui), que
// llegir-los costa una lectura i escriure'n un, una escriptura. El pla gratuït
// del KV deixa 1.000 escriptures al dia i les partides en fan unes 250: per
// això com a molt XAT_DIA missatges al dia entre tothom. I com a molt
// XAT_MINUT per minut cadascú, que ningú no l'ompli d'un cop.
// La web és pública: l'usuari pot esborrar un missatge des del xat privat
// amb el bot (/xat), com /trampes.
const XAT_MAX = 100, XAT_DIA = 300, XAT_MINUT = 3, XAT_LLARG = 200;
async function llegeixXat(env, recorda) {
  let x = null;
  try { x = JSON.parse((recorda ? await llegeixRecorda(env, 'xat') : await env.RECORDS.get('xat')) || 'null'); } catch {}
  return x && Array.isArray(x.m) ? x : { dia: '', avui: 0, ultim: 0, m: [] };
}
const netejaText = t => String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e]/g, ' ')
  .replace(/\s+/g, ' ').trim().slice(0, XAT_LLARG);
async function rutaXat(request, env) {
  if (request.method === 'GET') {
    const x = await llegeixXat(env, true);
    return json({ missatges: x.m, plens: x.dia === diaMadrid(0) && x.avui >= XAT_DIA });
  }
  if (request.method !== 'POST') return json({ error: 'metode no permes' }, 405);
  let cos;
  try { cos = await request.json(); } catch { return json({ error: 'cos invalid' }, 400); }
  // d'una a tres lletres, com als jocs (netejaNom): qui havia posat AI als jocs no podia escriure-hi
  if (!cos || !/^[A-Za-z0-9]{1,3}$/.test(String(cos.nom || ''))) return json({ error: 'inicials' }, 400);
  const n = netejaNom(cos.nom), text = netejaText(cos.text);
  if (!text) return json({ error: 'buit' }, 400);
  const x = await llegeixXat(env, false), ara = Date.now(), avui = diaMadrid(0);
  if (x.dia !== avui) { x.dia = avui; x.avui = 0; }
  if (x.avui >= XAT_DIA) return json({ error: 'ple' }, 400);
  if (x.m.filter(e => e.n === n && ara - e.t < 60e3).length >= XAT_MINUT) return json({ error: 'depressa' }, 400);
  const id = (x.ultim || 0) + 1;
  x.ultim = id; x.avui++;
  x.m.push({ i: id, n, m: text, t: ara });
  if (x.m.length > XAT_MAX) x.m = x.m.slice(-XAT_MAX);
  await desa(env, 'xat', JSON.stringify(x));
  return json({ ok: true, missatges: x.m });
}
// /xat al privat del bot: els últims 10, per esborrar-ne un amb /xat esborra N
async function textXat(env) {
  const x = await llegeixXat(env, false);
  if (!x.m.length) return '💬 Al xat de la portada encara no hi ha escrit ningú.';
  return '💬 <b>Els últims missatges del xat</b>\n' + x.m.slice(-10).map(e => '<b>' + e.i + '</b> · ' + esc(e.n) + ': ' + esc(e.m)).join('\n') +
    '\n\nPer esborrar-ne un: <code>/xat esborra</code> i el número. Avui se n\'han escrit ' + (x.dia === diaMadrid(0) ? x.avui : 0) + ' de ' + XAT_DIA + '.';
}

// ---- les trampes (/trampes) ----
// L'usuari va preguntar si es podia saber si algu feia trampes al concurs.
// Les respostes buscades al diccionari no les veu ningu, pero dues coses si
// que deixen rastre, i de cada partida del dia (la primera de cada inicials)
// se n'apunta prou per veure-les, a vigila:<joc>_dia:<data>:
//  - jugar-la dues vegades amb inicials diferents: la primera per saber la
//    solucio, la segona per fer-la be. Es veu si les dues venen del mateix
//    mobil (el numero a l'atzar de jocs-aparell, que no diu qui es) o de la
//    mateixa connexio en poca estona. De la connexio no es guarda l'adreca:
//    nomes un resum de 8 lletres que canvia cada dia, que serveix per veure
//    si dues partides son de la mateixa i prou.
//  - fer-la massa de pressa, que es el que passa quan ja saps la solucio:
//    el records.js envia quants segons fa que es va obrir el joc avui en
//    aquell mobil (o, als jocs pel temps, ja ho diuen els punts).
// Son pistes, no proves: dues persones de casa poden fer servir el mateix
// mobil o la mateixa wifi. Per aixo nomes ho diu al xat privat de qui porta
// el concurs (el primer que ho demana, a telegram:vigilant), mai al grup.
const PEL_TEMPS = { sopa_dia: 60, quadres_dia: 150, trencaclosques_dia: 120, encreuats_dia: 60 };   // menys segons que aixo: massa
const RAPID = {                       // [a partir d'aquests punts, en menys d'aquests segons]
  gofra_dia: [5, 60],                 // les 5 estrelles en menys d'un minut
  abecedari_dia: [2000, 100],         // 20 encerts o mes en menys d'un minut i 40
  abecedari_dificil_dia: [2000, 180],
  colles_dia: [600, 40],              // les 4 colles sense cap error en menys de 40 s
  penjat_dia: [800, 20],              // sense cap error en menys de 20 s
  poble_dia: [1000, 20],              // al primer intent en menys de 20 s
  paraula_dia: [500, 25],             // al primer o al segon intent en menys de 25 s
  fils_dia: [1000, 60],               // sense pagar cap pista en menys d'un minut
};
const MATEIXA_ESTONA = 3600e3;        // la mateixa connexio amb inicials diferents, en menys d'una hora

function massaRapid(joc, p, s) {
  if (joc in PEL_TEMPS) return p > 0 && 3600 - p < PEL_TEMPS[joc] ? 3600 - p : null;
  const r = RAPID[joc];
  return r && p >= r[0] && Number.isFinite(s) && s < r[1] ? s : null;
}

// La part de l'adreça que és de tota la casa. Amb les de tota la vida (IPv4),
// tota la casa en té una de sola. Amb les noves (IPv6), cada mòbil en té una
// de diferent, com «Carrer Major, 12 — 2n 1a»: la primera meitat (els primers
// 64 bits) és la de la casa, que la companyia dona a l'encaminador, i la
// segona, la de cada aparell. Comparant-les senceres, dos mòbils de la mateixa
// wifi semblaven dues connexions diferents. Les de tota la vida van senceres,
// com abans, i el resum que en surt és el mateix d'abans.
function laCasa(ip) {
  ip = String(ip).trim().toLowerCase().split('%')[0];
  if (!ip.includes(':')) return ip;
  const v4 = ip.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4 && /^(::ffff:|0:0:0:0:0:ffff:)/.test(ip)) return v4[1];   // una de tota la vida, escrita a la nova
  const [esq, dre] = ip.split('::');
  const a = esq ? esq.split(':') : [], b = dre ? dre.split(':') : [];
  const grups = dre === undefined ? a : a.concat(Array(Math.max(0, 8 - a.length - b.length)).fill('0'), b);
  return grups.slice(0, 4).map(h => (parseInt(h, 16) || 0).toString(16)).join(':') + '::/64';
}

async function connexio(request, env, dia) {
  const ip = request.headers.get('CF-Connecting-IP');
  if (!ip) return '';
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(laCasa(ip) + '|' + dia + '|' + (env.TELEGRAM_TOKEN || 'jocs')));
  return [...new Uint8Array(b)].slice(0, 4).map(x => x.toString(16).padStart(2, '0')).join('');
}

// el que es guarda de cada partida per veure les trampes (va amb qui ha jugat)
async function vigilaDe(request, env, dia, entrada, cos) {
  const a = /^[a-z0-9]{8,24}$/.test(cos.a || '') ? cos.a : '';
  const s = cos.s != null && cos.s !== '' && Number.isFinite(Number(cos.s)) ? Math.max(0, Math.round(Number(cos.s))) : null;
  let c = '';
  try { c = await connexio(request, env, dia); } catch {}
  return { n: entrada.n, p: entrada.p, t: entrada.t, a, c, s };
}

const horaMadrid = t => { try { return new Intl.DateTimeFormat('ca', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(t)); } catch { return new Date(t).toISOString().slice(11, 16); } };
const durada = s => s < 60 ? s + ' s' : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

// el que ha vist de cada joc un dia: una llista de linies, o cap
function sospites(joc, l, rapid = e => massaRapid(joc, e.p, e.s)) {
  const out = [], qui = e => '<b>' + esc(e.n) + '</b> (' + curt(joc, e.p) + ', ' + horaMadrid(e.t) + ')';
  const vistos = new Set();
  const grups = (camp) => {
    const g = {};
    for (const e of l) if (e[camp]) (g[e[camp]] = g[e[camp]] || []).push(e);
    return Object.values(g).filter(x => new Set(x.map(e => e.n)).size > 1);
  };
  for (const g of grups('a')) {
    out.push('📱 el mateix mòbil: ' + g.map(qui).join(' → '));
    g.forEach(e => vistos.add(e));
  }
  for (const g of grups('c')) {
    // nomes les que van una darrere l'altra en poca estona, i no ja dites
    const o = g.slice().sort((x, y) => x.t - y.t), tros = [];
    for (let i = 0; i < o.length; i++) {
      const prop = (i > 0 && o[i].t - o[i - 1].t < MATEIXA_ESTONA) || (i + 1 < o.length && o[i + 1].t - o[i].t < MATEIXA_ESTONA);
      if (prop) tros.push(o[i]);
    }
    if (new Set(tros.map(e => e.n)).size > 1 && !tros.every(e => vistos.has(e)))
      out.push('📶 la mateixa connexió en poca estona: ' + tros.map(qui).join(' → '));
  }
  for (const e of l) {
    const r = rapid(e);
    if (r != null) out.push('⚡ <b>' + esc(e.n) + '</b>: ' + curt(joc, e.p) + (joc in PEL_TEMPS ? '' : ' en ' + durada(r) + ' des que va obrir el joc'));
  }
  return out;
}

// el que hi ha apuntat de cada partida d'un dia (va amb qui hi ha jugat; els
// dies d'abans del 7 de desembre del 2026, a vigila:, a part)
async function vigilatDe(env, joc, dia) {
  let l = llegeixJugat(await env.RECORDS.get('jugat:' + joc + ':' + dia)).v;
  if (!l) { l = []; try { l = JSON.parse(await env.RECORDS.get('vigila:' + joc + ':' + dia) || '[]'); } catch {} }
  return l;
}
const jocsTrampes = dia => modeDe(dia) === 'nadal' ? NADAL.jocs : jocsDe(dia);
const MESOS_DE = ['de gener', 'de febrer', 'de març', "d'abril", 'de maig', 'de juny', 'de juliol', "d'agost", 'de setembre', "d'octubre", 'de novembre', 'de desembre'];
const quinDia = dia => dia === diaMadrid(0) ? "d'avui" : dia === diaMadrid(1) ? "d'ahir"
  : 'del ' + Number(dia.slice(8)) + ' ' + MESOS_DE[Number(dia.slice(5, 7)) - 1];
const AJUDA_TRAMPES = 'Avui: /trampes · ahir: /trampes_ahir\nTot el concurs: /trampes_concurs · la setmana: /trampes_setmana\n' +
  'Escrivint-ho: un dia, /trampes 14 · una persona, /trampes ABC';
const PEU_TRAMPES = '<i>Són pistes, no proves: dues persones de casa poden jugar amb el mateix mòbil o la mateixa wifi. ' +
  '📱 mateix mòbil · 📶 mateixa connexió, inicials diferents en menys d\'una hora · ⚡ massa de pressa: molt més que de costum i que els altres aquell dia.</i>';

async function textTrampes(env, dia) {
  const jocs = jocsTrampes(dia), { tot, rapids } = await llegeixPeriode(env, [dia], () => jocs), parts = [];
  for (const joc of jocs) {
    const l = tot.filter(x => x.joc === joc && x.dia === dia).map(x => x.e);
    const s = sospites(joc, l, e => rapids.has(e) ? rapids.get(e) : null);
    if (s.length) parts.push('<b>' + esc(NOM_DIARI(joc)) + '</b>\n' + s.join('\n'));
  }
  return '🕵️ <b>Trampes ' + quinDia(dia) + '</b> (' + dia + ')\n\n' +
    (parts.length ? parts.join('\n\n') : 'No hi he vist res d\'estrany. 👍') +
    '\n\n' + PEU_TRAMPES + '\n' + AJUDA_TRAMPES;
}

// «/trampes 14» és el dia 14 d'aquest mes (o del passat, si encara no hi hem
// arribat); també val la data sencera
function diaTrampes(arg) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(arg)) return isNaN(Date.parse(arg + 'T12:00:00Z')) ? null : arg;
  const n = Number(arg), avui = diaMadrid(0);
  if (!(n >= 1 && n <= 31)) return null;
  let a = Number(avui.slice(0, 4)), m = Number(avui.slice(5, 7));
  if (n > Number(avui.slice(8))) { m--; if (!m) { m = 12; a--; } }
  const d = a + '-' + String(m).padStart(2, '0') + '-' + String(n).padStart(2, '0');
  return !isNaN(Date.parse(d + 'T12:00:00Z')) && new Date(Date.parse(d + 'T12:00:00Z')).toISOString().slice(0, 10) === d ? d : null;
}

// Les trampes de molts dies alhora (/trampes_concurs, /trampes_setmana i
// /trampes ABC). Un sol dia pot ser casualitat; el que es repeteix, no tant.
// L'usuari ho va demanar l'últim dia del concurs de Nadal: amb /trampes
// només es podia mirar avui o ahir, i el que vol dir alguna cosa és el que
// passa dia rere dia. Són les mateixes dades de sempre (les que el Worker ja
// guarda 60 dies amb qui ha jugat): no cal res de nou als jocs.
function periodeTrampes(quin) {
  const avui = diaMadrid(0), dies = [];
  if (quin === 'concurs') {
    for (let d = NADAL.des; d <= NADAL.fins && d <= avui; d = sumaDies(d, 1)) dies.push(d);
    return { dies, jocs: () => NADAL.jocs, titol: 'del concurs de Nadal' };
  }
  for (let i = 6; i >= 0; i--) dies.push(diaMadrid(i));
  return { dies, jocs: jocsTrampes, titol: 'dels últims 7 dies' };
}
// Cada partida del dia de tots aquests dies: { joc, dia, e } (e: n, p, t, a, c, s)
async function pistesDe(env, dies, jocs) {
  const quines = dies.flatMap(dia => jocs(dia).map(joc => [joc, dia]));
  const totes = await Promise.all(quines.map(async ([joc, dia]) => (await vigilatDe(env, joc, dia)).map(e => ({ joc, dia, e }))));
  return totes.flat();
}
const nomCurt = joc => NOM_DIARI(joc).replace(/^(El |La |Les |Els |L')/, '');
const diaCurt = d => Number(d.slice(8)) + '/' + Number(d.slice(5, 7));
// Quant ha tardat: als jocs pel temps, el temps que ha fet; als altres, des
// que va obrir el joc aquell dia en aquell mòbil fins que el va acabar. A
// L'Estel no vol dir res: dura tot el dia.
const tardaDe = (joc, e) => joc === 'estel_dia' ? null : joc in PEL_TEMPS ? (e.p > 0 ? 3600 - e.p : null)
  : (e.s != null && Number.isFinite(e.s) ? e.s : null);
// les que surten bé, que són les que delaten qui ja sabia la solució
const surtBe = (joc, p) => joc in PEL_TEMPS ? p > 0 : !!RAPID[joc] && p >= RAPID[joc][0];
const mediana = v => { const o = v.slice().sort((a, b) => a - b), m = o.length >> 1; return o.length % 2 ? o[m] : Math.round((o[m - 1] + o[m]) / 2); };
const quantTarda = s => s >= 3600 ? '+1 h' : durada(s);

// ⚡ Massa de pressa. Al principi n'hi havia prou d'anar més de pressa que un
// límit (RAPID, PEL_TEMPS), i al concurs de Nadal en van sortir 38, de 9
// persones, gairebé tots a les Colles i al Penjat i tots els mateixos dies:
// el 17 de desembre, sis persones alhora a les Colles. Aquell dia el joc era
// fàcil, o qui el feia sempre hi va de pressa. L'usuari va voler que només
// sortís quan algú va molt més de pressa del que sol anar i del que van els
// altres aquell dia. Ara, a més del límit, cal:
//  - menys del 60% del temps de la segona més ràpida de les altres que han
//    sortit bé aquell dia (la segona, que si dues persones ho saben no es
//    tapin l'una a l'altra; si només n'hi ha una, aquella), i
//  - menys de la meitat del que tarda aquella persona, de mitjana, els altres
//    dies que li surt bé (com a mínim 3 dies).
// El que no es pot comparar (ningú més aquell dia, o massa pocs dies seus) no
// hi compta: aleshores mana el límit sol, com abans.
const RAPID_DIA = 0.6, RAPID_SEU = 0.5;
function rapidsDe(tot) {
  const bons = tot.filter(x => surtBe(x.joc, x.e.p) && tardaDe(x.joc, x.e) !== null);
  const perPartida = new Map(), perPersona = new Map(), out = new Map();
  const posa = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const x of bons) {
    const s = tardaDe(x.joc, x.e);
    posa(perPartida, x.joc + '|' + x.dia, { n: x.e.n, s });
    posa(perPersona, x.joc + '|' + x.e.n, { dia: x.dia, s });
  }
  for (const x of bons) {
    const r = massaRapid(x.joc, x.e.p, x.e.s);
    if (r === null) continue;
    const s = tardaDe(x.joc, x.e);
    const altres = perPartida.get(x.joc + '|' + x.dia).filter(y => y.n !== x.e.n).map(y => y.s).sort((a, b) => a - b);
    if (altres.length && !(s < RAPID_DIA * altres[Math.min(1, altres.length - 1)])) continue;
    const seus = perPersona.get(x.joc + '|' + x.e.n).filter(y => y.dia !== x.dia).map(y => y.s);
    if (seus.length >= 3 && !(s < RAPID_SEU * mediana(seus))) continue;
    out.set(x.e, r);
  }
  return out;
}
// Per saber què és «de costum», també es llegeixen els 14 dies d'abans i
// (fins avui) els 14 de després. periode: només els dies que es volen veure.
const DIES_HISTORIA = 14;
async function llegeixPeriode(env, dies, jocs) {
  const fins = dies[dies.length - 1], avui = diaMadrid(0), tots = [];
  let fi = sumaDies(fins, DIES_HISTORIA);
  if (fi > avui) fi = fins > avui ? fins : avui;
  for (let d = sumaDies(dies[0], -DIES_HISTORIA); d <= fi; d = sumaDies(d, 1)) tots.push(d);
  const tot = await pistesDe(env, tots, jocs);
  return { tot, rapids: rapidsDe(tot), periode: tot.filter(x => x.dia >= dies[0] && x.dia <= fins) };
}
const vegades = (n, u, us) => n + ' ' + (n === 1 ? u : us);
// les parelles d'inicials que han jugat la mateixa partida amb el mateix mòbil,
// o amb la mateixa connexió en poca estona (com sospites, però de tots els dies)
function parellesDe(tot) {
  const perPartida = new Map(), mobil = new Map(), xarxa = new Map();
  for (const x of tot) { const k = x.joc + '|' + x.dia; if (!perPartida.has(k)) perPartida.set(k, []); perPartida.get(k).push(x); }
  const suma = (m, a, b, dia) => { const k = [a, b].sort().join('|'), v = m.get(k) || { n: 0, dies: new Set() }; v.n++; v.dies.add(dia); m.set(k, v); };
  for (const l of perPartida.values()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const x = l[i].e, y = l[j].e;
    if (x.n === y.n) continue;
    if (x.a && x.a === y.a) suma(mobil, x.n, y.n, l[i].dia);
    else if (x.c && x.c === y.c && Math.abs(x.t - y.t) < MATEIXA_ESTONA) suma(xarxa, x.n, y.n, l[i].dia);
  }
  return { mobil, xarxa };
}
const llistaParelles = (m, nom) => [...m].filter(([k]) => !nom || k.split('|').includes(nom)).sort((a, b) => b[1].n - a[1].n)
  .map(([k, v]) => '• ' + k.split('|').map(n => '<b>' + esc(n) + '</b>').join(' i ') + ': ' + vegades(v.n, 'partida', 'partides') + ', ' + vegades(v.dies.size, 'dia', 'dies'));

async function textPistes(env, quin) {
  const P = periodeTrampes(quin);
  if (!P.dies.length) return 'El concurs de Nadal encara no ha començat.';
  const cap = '🕵️ <b>Trampes ' + P.titol + '</b> (del ' + diaCurt(P.dies[0]) + ' al ' + diaCurt(P.dies[P.dies.length - 1]) + ')';
  const { rapids, periode: tot } = await llegeixPeriode(env, P.dies, P.jocs);
  if (!tot.length) return cap + '\n\nNo hi ha cap partida apuntada.\n\n' + AJUDA_TRAMPES;
  const parts = [cap];
  // ⚡
  const rap = new Map();
  for (const { joc, dia, e } of tot) {
    const r = rapids.get(e);
    if (r == null) continue;
    if (!rap.has(e.n)) rap.set(e.n, []);
    rap.get(e.n).push(esc(nomCurt(joc)) + ' ' + diaCurt(dia) + ' (' + curt(joc, e.p) + (joc in PEL_TEMPS ? '' : ' en ' + durada(r)) + ')');
  }
  parts.push('⚡ <b>Massa de pressa</b>: molt més que de costum i que els altres aquell dia\n' + (rap.size
    ? [...rap].sort((a, b) => b[1].length - a[1].length).map(([n, l]) => '• <b>' + esc(n) + '</b>, ' + vegades(l.length, 'vegada', 'vegades') + ': ' + l.join(', ')).join('\n')
    : 'Ningú. 👍'));
  // 📱 i 📶
  const { mobil, xarxa } = parellesDe(tot);
  parts.push('📱 <b>El mateix mòbil</b>, inicials diferents, a la mateixa partida\n' + (mobil.size ? llistaParelles(mobil).join('\n') : 'Ningú. 👍'));
  parts.push('📶 <b>La mateixa connexió</b>, inicials diferents, en menys d\'una hora\n' + (xarxa.size ? llistaParelles(xarxa).join('\n') : 'Ningú. 👍'));
  // ⏱ de cada joc, del més ràpid al més lent
  const perJoc = new Map();
  for (const { joc, e } of tot) {
    const s = tardaDe(joc, e);
    if (s === null) continue;
    if (!perJoc.has(joc)) perJoc.set(joc, new Map());
    const m = perJoc.get(joc), x = m.get(e.n) || { v: [], be: [] };
    x.v.push(s);
    if (surtBe(joc, e.p)) x.be.push(s);
    m.set(e.n, x);
  }
  const linies = [];
  for (const [joc, m] of perJoc) {
    const l = [...m].filter(([, x]) => x.v.length >= 3).sort((a, b) => mediana(a[1].v) - mediana(b[1].v));
    if (l.length) linies.push('<b>' + esc(nomCurt(joc)) + '</b>: ' + l.map(([n, x]) =>
      esc(n) + ' ' + quantTarda(mediana(x.v)) + (x.be.length ? ' (' + quantTarda(Math.min(...x.be)) + ')' : '')).join(' · '));
  }
  if (linies.length) parts.push('⏱ <b>Quant tarda cadascú</b>, de mitjana, i entre parèntesis la més ràpida de les que li han sortit bé\n' +
    linies.join('\n') + '\n<i>Des que obre el joc aquell dia en aquell mòbil fins que l\'acaba (a la Sopa, el temps que fa). Si l\'obre i hi torna més tard, compta tot. Només qui hi ha jugat 3 vegades o més.</i>');
  parts.push(PEU_TRAMPES + '\nUna persona, dia per dia: /trampes ABC');
  return parts.join('\n\n');
}

// /trampes ABC: les partides d'una persona, dia per dia, i amb qui ha
// compartit el mòbil o la connexió. Durant el concurs i fins al 27, el concurs;
// després, la setmana.
async function textPersona(env, nom) {
  const P = periodeTrampes(['nadal', 'final'].includes(modeDe(diaMadrid(0))) ? 'concurs' : 'setmana');
  const { rapids, periode: tot } = P.dies.length ? await llegeixPeriode(env, P.dies, P.jocs) : { rapids: new Map(), periode: [] };
  const seves = tot.filter(x => x.e.n === nom);
  if (!seves.length) return 'No trobo cap partida de <b>' + esc(nom) + '</b> ' + P.titol + '.\n\n' + AJUDA_TRAMPES;
  const perDia = new Map(), med = new Map(), meva = new Map();
  for (const x of seves) { if (!perDia.has(x.dia)) perDia.set(x.dia, []); perDia.get(x.dia).push(x); }
  for (const { joc, e } of tot) {
    const s = tardaDe(joc, e);
    if (s === null) continue;
    for (const m of e.n === nom ? [med, meva] : [med]) { if (!m.has(joc)) m.set(joc, []); m.get(joc).push(s); }
  }
  const linies = [...perDia].map(([dia, l]) => {
    // L'Estel no hi surt: dura tot el dia i el que s'apunta és la primera vegada que envia punts
    const fets = l.filter(x => x.joc !== 'estel_dia').map(({ joc, e }) => {
      const s = tardaDe(joc, e);
      return esc(nomCurt(joc)) + ' ' + curt(joc, e.p) + (e.m ? ' (a mitges)' : '') + (s !== null && !(joc in PEL_TEMPS) ? ' en ' + quantTarda(s) : '') + (rapids.has(e) ? ' ⚡' : '');
    });
    return '<b>' + diaCurt(dia) + '</b> ' + (fets.length ? fets.join(' · ') : "només L'Estel");
  });
  const mitjanes = m => [...m].map(([j, v]) => esc(nomCurt(j)) + ' ' + quantTarda(mediana(v))).join(' · ');
  const { mobil, xarxa } = parellesDe(tot), m = llistaParelles(mobil, nom), x = llistaParelles(xarxa, nom);
  return '🕵️ <b>' + esc(nom) + '</b>, dia per dia (' + P.titol + ')\n\n' + linies.join('\n') +
    (meva.size ? '\n\n<b>' + esc(nom) + '</b>, de mitjana: ' + mitjanes(meva) : '') +
    '\n<b>Tothom</b>, de mitjana: ' + mitjanes(med) +
    '\n\n📱 ' + (m.length ? 'El mateix mòbil que:\n' + m.join('\n') : 'Cap altre amb el seu mòbil a la mateixa partida.') +
    '\n📶 ' + (x.length ? 'La mateixa connexió en poca estona que:\n' + x.join('\n') : 'Ningú amb la seva connexió en poca estona.') +
    '\n\n<i>Els temps són des que obre el joc aquell dia en aquell mòbil fins que l\'acaba (a la Sopa, el temps que fa). Són pistes, no proves.</i>';
}

// Telegram no deixa passar de 4.096 lletres per missatge: es parteix per
// paràgrafs (i, si un paràgraf tot sol no hi cap, per ratlles)
function trossos(text, max = 3900) {
  const out = [];
  let ara = '';
  const posa = (t, sep) => {
    if (ara && (ara + sep + t).length > max) { out.push(ara); ara = ''; }
    ara = ara ? ara + sep + t : t;
  };
  for (const p of text.split('\n\n')) {
    if (p.length <= max) posa(p, '\n\n');
    else p.split('\n').forEach((r, i) => posa(r.slice(0, max), i ? '\n' : '\n\n'));
  }
  if (ara) out.push(ara);
  return out;
}

// Una partida del dia. Nomes s'hi pot apuntar el mateix dia (amb un dia de
// marge per les hores de diferencia): les dels dies passats ja estan tancades.
async function diari(request, env, joc, dia) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia || '') || isNaN(Date.parse(dia + 'T00:00:00Z')))
    return json({ error: 'dia invalid' }, 400);
  const clau = joc + ':' + dia;
  if (request.method === 'GET') return json(await llegir(env, clau, true));
  if (request.method !== 'POST') return json({ error: 'metode no permes' }, 405);
  if (Date.now() - Date.parse(dia + 'T00:00:00Z') > 60 * 3600e3) return json({ error: 'aquest dia ja esta tancat' }, 400);
  // La d'un dia que encara no ha començat no s'apunta: amb el rellotge del mòbil
  // avançat es podria jugar la de demà, i cada dilluns tothom ha de començar de
  // zero. (Una hora de marge, pels rellotges que van una mica avançats.)
  if (dia > diaMadrid(-1 / 24)) return json({ error: 'aquest dia encara no ha comencat' }, 400);
  let cos;
  try { cos = await request.json(); } catch { return json({ error: 'cos invalid' }, 400); }
  const punts = Math.floor(Number(cos.punts));
  // 0 vol dir que hi has jugat i no has fet res (la Gofra sense acabar, cap
  // colla...): no entra a la taula, pero queda apuntat que hi has jugat, que
  // a la lliga de la setmana val un punt
  if (!Number.isFinite(punts) || punts < 0 || punts > DIARIS[joc]) return json({ error: 'puntuacio fora de rang' }, 400);
  const entrada = { n: netejaNom(cos.nom), p: punts, t: Date.now() };
  const llista = await llegir(env, clau);
  // Nomes compta la primera partida del dia de cada inicials. Al mateix mobil
  // ja no es pot tornar a jugar, pero des d'un altre (o des de l'ordinador)
  // si: l'usuari va veure que algu la podia fer dues vegades. Es guarda qui
  // ja hi ha jugat a part de la taula, perque la taula nomes te els 10 millors.
  //
  // cos.m: es va deixar a mitges, i el mòbil l'envia l'endemà (vegeu
  // recullMitges). Si després arriba l'acabada (es va acabar sense cobertura,
  // o amb el joc obert passada la mitjanit), l'acabada mana.
  const jv = llegeixJugat(await env.RECORDS.get('jugat:' + clau)), jugat = jv.n;
  const jaHi = jugat.includes(entrada.n) || llista.some(e => e.n === entrada.n);
  const aMitges = !!cos.m, eraAMitges = jv.m.includes(entrada.n);
  if (jaHi && !eraAMitges && !ACTUALITZA.has(joc)) return json({ top: llista, posicio: 0, repetida: true });
  if (eraAMitges && !aMitges) {
    jv.m = jv.m.filter(n => n !== entrada.n);
    jv.v = (jv.v || []).filter(e => !(e.n === entrada.n && e.m)).concat(await vigilaDe(request, env, dia, entrada, cos)).slice(-200);
    await desaJugat(env, clau, jv);
  }
  if (jaHi) {
    const seva = llista.find(e => e.n === entrada.n);
    if (!punts || (seva && seva.p >= punts)) return json({ top: llista, posicio: seva ? posicioDe(llista, seva) : 0 });
    const nova = llista.filter(e => e.n !== entrada.n);
    nova.push(entrada);
    nova.sort((a, b) => b.p - a.p || a.t - b.t);
    const ret = retallaDia(nova);
    await desa(env, 'joc:' + clau, JSON.stringify(ret), { expirationTtl: DIES_DIARI * 86400 });
    return json({ top: ret, posicio: posicioDe(ret, entrada) });
  }
  jugat.push(entrada.n);
  if (aMitges) jv.m.push(entrada.n);
  jv.v = (jv.v || []).concat({ ...await vigilaDe(request, env, dia, entrada, cos), ...(aMitges ? { m: 1 } : {}) }).slice(-200);
  await desaJugat(env, clau, jv);
  if (!punts) return json({ top: llista, posicio: 0, jugat: true });
  llista.push(entrada);
  llista.sort((a, b) => b.p - a.p || a.t - b.t);
  const retallada = retallaDia(llista);
  await desa(env, 'joc:' + clau, JSON.stringify(retallada), { expirationTtl: DIES_DIARI * 86400 });
  return json({ top: retallada, posicio: posicioDe(retallada, entrada) });
}

// ===== LES QUE ES QUEDEN A MITGES =====
// L'usuari va voler que, si algú deixa una partida del dia a mitges i no
// l'acaba, li comptin els punts que portava. En sortir del joc, el mòbil els
// envia aquí (POST /mitges/<joc>_dia/<dia>) i es guarden a part, una clau per
// persona i joc: a la taula no hi surten, que encara la pot acabar, i així dues
// persones que surten alhora no es trepitgen. L'endemà, la primera petició
// (recullMitges) posa a la taula d'ahir les de qui no l'ha acabada, ABANS de
// dir qui va guanyar i de tancar la setmana: si s'esperés que cadascú tornés a
// obrir l'app, el podi del matí ja estaria anunciat, i les del diumenge al
// vespre ja no entrarien a la lliga.
async function apuntaMitges(request, env, joc, dia) {
  if (request.method !== 'POST' || !(joc in DIARIS) || !/^\d{4}-\d{2}-\d{2}$/.test(dia || '')) return json({ error: 'no' }, 400);
  let cos;
  try { cos = await request.json(); } catch { return json({ error: 'cos invalid' }, 400); }
  const p = Math.floor(Number(cos.punts));
  if (!cos.nom || !Number.isFinite(p) || p <= 0 || p > DIARIS[joc]) return json({ error: 'puntuacio fora de rang' }, 400);
  // les d'un altre dia ja són a la taula: el mòbil les envia com una acabada
  if (dia !== diaMadrid(0)) return json({ ok: true, tard: true });
  const n = netejaNom(cos.nom), clau = 'mitges:' + dia + ':' + joc + ':' + n;
  const { metadata: ja } = await env.RECORDS.getWithMetadata(clau);
  if (ja && ja.p >= p) return json({ ok: true });
  const { t, a, c } = await vigilaDe(request, env, dia, { n, p, t: Date.now() }, cos);
  await env.RECORDS.put(clau, '', { metadata: { p, t, a, c }, expirationTtl: 3 * 86400 });
  return json({ ok: true });
}
// Si dues instàncies ho fan alhora no passa res: totes dues hi posen el mateix.
// (També les d'un dia o dos abans, per si un dia no hi va entrar ningú.)
async function recullMitges(env) {
  // (amb sumaDies i no amb diaMadrid(1): la nit que canvia l'hora, de dotze a
  // una, 24 hores enrere encara és abans-d'ahir. I el dia es mira un sol cop, al
  // principi: si la mitjanit arriba a mig fer, no ha de donar per recollit un dia
  // que encara no ho és)
  const avui = diaMadrid(0), fa = k => sumaDies(avui, -k), fet = await env.RECORDS.get('mitges:fet');
  if (fet && fet >= fa(1)) return;
  // tots els dies alhora, i a cada dia tots els jocs alhora: són claus diferents,
  // i d'un en un, amb el KV lent, eren 8 segons dels 30 que hi ha (anunciaAhir)
  await Promise.all([3, 2, 1].map(fa).filter(dia => !fet || fet < dia).map(dia => recullDia(env, dia)));
  await env.RECORDS.put('mitges:fet', fa(1));
}
async function recullDia(env, dia) {
  const perJoc = {};
  let cursor;
  do {
    const r = await env.RECORDS.list({ prefix: 'mitges:' + dia + ':', cursor });
    for (const { name, metadata } of r.keys) {
      const [, , joc, n] = name.split(':');
      if (joc in DIARIS && n && metadata && metadata.p > 0) (perJoc[joc] = perJoc[joc] || []).push({ n, ...metadata });
    }
    cursor = r.list_complete ? null : r.cursor;
  } while (cursor);
  await Promise.all(Object.keys(perJoc).map(async joc => {
    const clau = joc + ':' + dia;
    const [llista, jugat] = await Promise.all([llegir(env, clau), env.RECORDS.get('jugat:' + clau)]);
    const abans = JSON.stringify(llista), jv = llegeixJugat(jugat);
    jv.v = jv.v || [];
    let nous = false;
    for (const e of perJoc[joc].sort((a, b) => b.p - a.p)) {
      const hiEs = jv.n.includes(e.n), aLaTaula = llista.some(x => x.n === e.n);
      if (hiEs ? !jv.m.includes(e.n) : aLaTaula) continue;                     // la va acabar
      // cada mòbil només en té una de cada joc: si ja hi és amb unes altres
      // inicials (se les va canviar pel camí), és la mateixa partida
      if (e.a && jv.v.some(x => x.a === e.a && x.n !== e.n)) continue;
      if (!hiEs) { jv.n.push(e.n); jv.m.push(e.n); jv.v.push({ n: e.n, p: e.p, t: e.t, a: e.a, c: e.c, s: null, m: 1 }); nous = true; }
      // encara que ja sigui a la llista de qui hi ha jugat: una altra petició que
      // ho fa alhora potser encara no ha arribat a desar la taula
      if (!aLaTaula) llista.push({ n: e.n, p: e.p, t: e.t });
    }
    if (nous) await desaJugat(env, clau, { ...jv, v: jv.v.slice(-200) });
    const ara = JSON.stringify(retallaDia(llista.sort((a, b) => b.p - a.p || a.t - b.t)));
    if (ara !== abans) await desa(env, 'joc:' + clau, ara, { expirationTtl: DIES_DIARI * 86400 });
  }));
}
// la posició compartida (1 = primer), o 0 si no hi és
function posicioDe(llista, e) { const i = llista.indexOf(e); return i < 0 ? 0 : rangs(llista)[i] + 1; }

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    // les d'ahir que es van quedar a mitges, el podi d'ahir, si encara no s'ha
    // avisat (despres de respondre), els jocs nous i, els dilluns, la setmana
    // passada al palmares (amb bot o sense)
    // Abans es feia a cada petició, i eren unes 6 lectures cada vegada (una
    // portada en fa tres, de peticions). Ara cada instància del Worker ho fa
    // un cop al dia; si en un altre moment hi ha res a fer (el grup encara no
    // és apuntat...), ja ho farà l'endemà o la instància següent.
    let recull = null;
    if (!ambMemoria(env) || feinesFetes.get(env.RECORDS) !== diaMadrid(0)) {
      if (ambMemoria(env)) feinesFetes.set(env.RECORDS, diaMadrid(0));
      recull = recullMitges(env).catch(() => {});
      const a = recull.then(() => tancaNadal(env)).catch(() => {}).then(() => tancaSetmana(env)).catch(() => {}).then(() => env.TELEGRAM_TOKEN &&
        anunciaAhir(env).catch(() => {}).then(() => anunciaLliga(env)).catch(() => {})
          .then(() => anunciaNadal(env)).catch(() => {})
          .then(() => anunciaLligaPrevia(env)).catch(() => {})
          .then(() => anunciaLligaNous(env)).catch(() => {})
          .then(() => anunciaSorteig(env)).catch(() => {})
          .then(() => anunciaNous(env))).catch(() => {});
      if (ctx && ctx.waitUntil) ctx.waitUntil(a); else await a;
    }

    const url = new URL(request.url);
    const parts = url.pathname.split('/').filter(Boolean);   // ['records', 'tetris']

    if (parts[0] === 'telegram') {
      if (parts[1] === 'activa' && request.method === 'GET') return activa(env, url.origin);
      if (!parts[1] && request.method === 'POST') {
        // Nomes Telegram coneix la contrasenya: qualsevol altre, fora.
        if (!env.TELEGRAM_TOKEN ||
            request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== await contrasenya(env))
          return new Response('no', { status: 403 });
        let upd;
        try { upd = await request.json(); } catch { return new Response('ok'); }
        // Si una ordre falla, a Telegram li diem igualment que d'acord: si no,
        // la tornaria a enviar una vegada i una altra.
        if (upd && upd.message && upd.message.chat) { try { await ordre(env, upd.message); } catch {} }
        return new Response('ok');
      }
      return json({ error: 'no' }, 404);
    }

    // d'on surten els punts d'unes inicials (la portada, tocant un nom)
    if (parts[0] === 'lliga' && parts[1] === 'detall' && request.method === 'GET') {
      const q = url.searchParams.get('nom');
      if (!q) return json({ error: 'nom invalid' }, 400);
      return json(await detall(env, diaMadrid(0), netejaNom(q)));
    }

    // la lliga de la setmana i, de cada partida del dia, qui guanya avui
    if (parts[0] === 'lliga' && request.method === 'GET') {
      const avui = diaMadrid(0);
      const nom = url.searchParams.get('nom');
      const n = nom ? netejaNom(nom) : null;
      // del 30 de novembre al 27 de desembre, el concurs de Nadal en lloc de la lliga
      const l = modeDe(avui) === 'lliga' ? await lliga(env, dillunsDe(avui), avui, n) : await lligaNadal(env, avui, n);
      l.palmares = await medallesDe(env);
      // la portada explica el canvi dels empats només quan ja hi ha aquest Worker
      l.empats = true;
      // i la portada deixa tocar els noms només si ja hi ha /lliga/detall
      l.detall = true;
      return json(l);
    }

    // la còpia de seguretat (la fa GitHub cada nit)
    if (parts[0] === 'copia' && request.method === 'GET') return json(await trosCopia(env, url.searchParams.get('quines'), url.searchParams.get('cursor')));

    // un aparell ha obert un joc per primer cop avui
    if (parts[0] === 'visita' && request.method === 'POST') return apuntaVisita(request, env);
    if (parts[0] === 'xat') return rutaXat(request, env);
    // els punts d'una partida del dia que encara no s'ha acabat
    if (parts[0] === 'mitges') return apuntaMitges(request, env, parts[1], parts[2]);

    if (parts[0] !== 'records') {
      return json({ ok: true, servei: 'jocs-records', jocs: Object.keys(JOCS) });
    }

    const joc = parts[1];

    if (joc in DIARIS) {
      // Una d'ahir que arriba ara (el mòbil de qui la va deixar a mitges, o qui
      // l'ha acabada passada la mitjanit): primer hi han de ser les que recull
      // el Worker. Si totes dues coses escrivissin alhora a la mateixa taula,
      // l'una es menjaria l'altra.
      if (request.method === 'POST' && parts[2] < diaMadrid(0)) await (recull || recullMitges(env).catch(() => {}));
      return diari(request, env, joc, parts[2]);
    }

    // tots els jocs de cop, per pintar la taula de la pagina principal
    if (!joc) {
      if (request.method !== 'GET') return json({ error: 'metode no permes' }, 405);
      return json(await resum(env));
    }

    if (!(joc in JOCS)) return json({ error: 'joc desconegut' }, 404);

    if (request.method === 'GET') return json(await llegir(env, joc, true));

    if (request.method === 'POST') {
      let cos;
      try {
        cos = await request.json();
      } catch {
        return json({ error: 'cos invalid' }, 400);
      }

      const punts = Math.floor(Number(cos.punts));
      if (!Number.isFinite(punts) || punts <= 0 || punts > JOCS[joc]) {
        return json({ error: 'puntuacio fora de rang' }, 400);
      }
      const nom = netejaNom(cos.nom);

      const entrada = { n: nom, p: punts, t: Date.now() };
      let llista = await llegir(env, joc);
      const abans = llista[0] || null;
      if (UNA_PER_NOM.has(joc)) {
        const seva = llista.find(e => e.n === nom);
        // si ja hi era amb mes punts, no canvia res
        if (seva && seva.p >= punts) return json({ top: llista, posicio: 0 });
        llista = llista.filter(e => e.n !== nom);
      }
      llista.push(entrada);
      llista.sort((a, b) => b.p - a.p || a.t - b.t);   // a igualtat de punts, mana qui hi va arribar abans
      const retallada = llista.slice(0, TOP);
      const posicio = retallada.indexOf(entrada) + 1;
      // Si no entra als 10 millors, la taula queda igual: no cal escriure res.
      // Abans s'escrivia igualment (i el resum també), i cada dia les
      // estrelles acumulades de tothom que no era als 10 gastaven dues
      // escriptures del KV per no canviar res.
      if (!posicio) return json({ top: retallada, posicio: 0 });
      await desa(env, 'joc:' + joc, JSON.stringify(retallada));
      // La portada només ensenya qui mana a cada joc: el resum només es
      // toca quan canvia el primer (o els seus punts).
      const nou = retallada[0];
      if (!abans || nou.n !== abans.n || nou.p !== abans.p) { try { await posaAlResum(env, joc, retallada); } catch {} }

      // Numero 1 nou: s'avisa el grup de Telegram. Es fa "despres" (waitUntil):
      // el joc rep la resposta de seguida, i si Telegram falla o va lent, la
      // puntuacio ja esta desada igualment.
      // A les taules d'una entrada per nom, el primer que suma estrelles cada
      // dia seguiria essent el numero 1: nomes s'avisa quan canvia qui mana.
      const mateix = UNA_PER_NOM.has(joc) && abans && abans.n === nom;
      if (posicio === 1 && !mateix && env.TELEGRAM_TOKEN) {
        const avis = avisaRecord(env, joc, entrada, abans).catch(() => {});
        if (ctx && ctx.waitUntil) ctx.waitUntil(avis); else await avis;
      }

      // posicio a la taula, o 0 si no ha entrat entre els deu millors
      return json({ top: retallada, posicio });
    }

    return json({ error: 'metode no permes' }, 405);
  },
};
