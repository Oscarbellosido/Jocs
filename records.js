/**
 * Records compartits entre tots els jugadors.
 *
 * Parla amb el Worker de Cloudflare que guarda els 10 millors de cada joc.
 * Si no hi ha connexio, tot segueix funcionant amb el record local de sempre:
 * cap joc no s'ha de quedar penjat perque falli la xarxa.
 */
const Records = (() => {
  const URL_BASE = 'https://jocs-records.oscarbellosido.workers.dev';

  // ---- quantes vegades obres cada joc ----
  // Per a l'ordre MÉS JUGATS de la portada. Ho compta el joc mateix en
  // obrir-se, i no la portada en tocar la fitxa: si no, el que obries des de
  // l'enllaç del bot, o quan l'app s'obria directament on eres, no comptava.
  // Tornar a carregar la pagina o tornar-hi enrere no compta. Es desa per nom
  // de fitxer (jocs-obertes), amb l'hora de l'ultima vegada.
  // ---- NOVA VERSIÓ ----
  // L'usuari va demanar que, quan s'arregla o es millora un joc, surti un
  // avís. Cada canvi que es nota s'apunta aquí: el fitxer, quan es va pujar
  // (hora de Greenwich) i què ha canviat, en poques paraules. Qui ja hi havia
  // obert des d'aquella hora veu NOVA VERSIÓ a la portada i, en obrir el
  // joc, un rètol amb el que ha canviat, una sola vegada. Als 14 dies (DIES_NOVETAT)
  // ja no surt. Els jocs que encara són NOU no ho diuen: tot és nou.
  // Al principi només ho deia a qui ja hi havia jugat en aquest mòbil, i l'usuari
  // no ho veia: a l'ordinador mai no havia obert el Trencaclosques.
  const NOVETATS = {
    'track_field.html':   ['2026-11-05T12:31Z', 'un estadi de nit i un atleta amb cos'],
    'moon_patrol.html':   ['2026-11-05T13:18Z', 'paisatge de debò i un cotxe lunar de sis rodes'],
    'amunt.html':         ['2026-11-05T13:20Z', 'del prat a l\'espai, amb un ninot nou'],
    'donkey_kong.html':   ['2026-11-05T13:23Z', 'bigues de ferro, barrils que giren i personatges nous'],
    'frogger.html':       ['2026-11-05T13:25Z', 'un riu que es mou, tortugues amb closca i cotxes nous'],
    'nibbler.html':       ['2026-11-05T13:27Z', 'parets noves i una serp de debò'],
    'missile_command.html': ['2026-11-05T13:29Z', 'ciutats amb finestres i explosions de llum'],
    'centipede.html':     ['2026-11-05T13:31Z', 'bolets de debò, un centpeus amb potes i un gnom'],
    'tetris.html':        ['2026-11-05T13:32Z', 'peces amb relleu'],
    'sopa.html':          ['2026-12-03T06:00Z', 'el rellotge ja no es pot aturar: corre encara que surtis de l\'app'],
    'trencaclosques.html': ['2026-11-20T10:12Z', 'pots triar el fons fosc o clar (botó ◐), per veure millor les peces'],
    'impremta.html':      ['2026-12-25T15:50Z', 's\'explica pas a pas: com es juga, la botiga i el censor'],
    'xifres.html':        ['2026-11-18T09:45Z', 'tic-tac els últims deu segons de cada ronda'],
    'gofra.html':         ['2026-11-18T12:50Z', 'si l\'acabes sense cobertura, s\'envia sola a la taula quan en tornes a tenir'],
    'tresor.html':        ['2026-11-07T22:10Z', 'setze proves en lloc de deu, més difícils i amb només dues pistes'],
    'abecedari.html':     ['2026-12-25T23:00Z', '1.466 paraules noves, a la roda i a la difícil'],
    'milio.html':         ['2026-12-25T23:05Z', 'un funicular, la barretina que salva la bola i focs artificials al milió'],
  };
  const DIES_NOVETAT = 14;
  // ---- qui hi entra per primer cop ----
  // Qui obre la col·lecció per primer cop en un aparell no ha de veure JOC
  // NOU ni NOVA VERSIÓ: per a ell tot és nou, i la llista de dalt era una
  // paret d'avisos (ho va veure l'usuari). Es recorda quan hi vas entrar
  // (jocs-primer) i només s'avisa del que ha sortit o canviat després. Qui
  // ja hi havia jugat abans que això existís (té jocs-obertes, jocs-aparell,
  // inicials o algun rècord desat) compta com d'abans de tot (0).
  let primer = 0;
  try {
    const v = localStorage.getItem('jocs-primer');
    if (v !== null) primer = +v || 0;
    else {
      const vell = Object.keys(localStorage).some(k => /^(jocs-obertes|jocs-jugats|jocs-aparell|jugador|best_)/.test(k));
      primer = vell ? 0 : Date.now();
      localStorage.setItem('jocs-primer', String(primer));
    }
  } catch (e) { }
  // Torna [data, text] si el joc té una novetat que encara no has vist: no
  // l'has obert des del canvi ('ultima' és l'última vegada que el vas obrir).
  function novetat(f, ultima, ara) {
    const n = NOVETATS[f]; if (!n) return null;
    const d = Date.parse(n[0]); ara = ara || Date.now();
    ultima = Math.max(ultima || 0, primer);
    if (!(ara - d < DIES_NOVETAT * 864e5) || ara < d || (ultima && ultima >= d)) return null;
    return n;
  }
  function avisNovetat(text) {
    const fes = () => {
      const r = document.createElement('div');
      r.id = 'nova-versio';
      r.setAttribute('role', 'status');
      r.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top) + 54px);' +
        'transform:translateX(-50%);z-index:10000;pointer-events:none;width:max-content;max-width:90vw;' +
        'box-sizing:border-box;padding:8px 12px;border:1px solid #2ec27e;border-radius:10px;' +
        'background:#0c2a1c;color:#c8f5dc;font:bold 13px/1.35 monospace;text-align:center;' +
        'box-shadow:0 3px 14px #000c;transition:opacity .6s';
      r.innerHTML = '<b style="color:#fff;background:#1f9d5c;border-radius:3px;padding:0 5px;margin-right:6px">NOVA VERSIÓ</b>';
      r.appendChild(document.createTextNode(text.charAt(0).toUpperCase() + text.slice(1) + '.'));
      document.body.appendChild(r);
      setTimeout(() => { r.style.opacity = '0'; }, 6500);
      setTimeout(() => r.remove(), 7200);
    };
    if (document.body) setTimeout(fes, 300); else addEventListener('DOMContentLoaded', () => setTimeout(fes, 300));
  }

  try {
    const f = location.pathname.split('/').pop() || '';
    const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    if (/\.html$/.test(f) && f !== 'index.html' && !(nav && (nav.type === 'reload' || nav.type === 'back_forward'))) {
      const c = JSON.parse(localStorage.getItem('jocs-obertes') || '{}');
      const e = c[f] || (c[f] = { n: 0, t: 0 });
      const nv = novetat(f, e.t);
      if (nv) avisNovetat(nv[1]);
      e.n++; e.t = Date.now();
      localStorage.setItem('jocs-obertes', JSON.stringify(c));
    }
  } catch (e) { }

  // ---- quanta gent hi juga (/visites al bot) ----
  // Cada aparell té un número a l'atzar (jocs-aparell) que no diu qui és. El
  // primer cop que obre cada joc (o la portada) en un dia, ho diu al Worker,
  // i el bot ho compta. Només una vegada per joc i dia: el servei gratuït
  // deixa poques escriptures al dia, i els rècords també en gasten. Si falla
  // (sense connexió), es tornarà a provar la propera vegada que s'obri.
  const aparell = () => {
    try {
      let a = localStorage.getItem('jocs-aparell');
      if (!/^[a-z0-9]{8,24}$/.test(a || '')) {
        const b = new Uint8Array(8); crypto.getRandomValues(b);
        a = [...b].map(x => (x % 36).toString(36)).join('') + Date.now().toString(36).slice(-4);
        localStorage.setItem('jocs-aparell', a);
      }
      return a;
    } catch (e) { return ''; }
  };
  // Quan es va obrir aquest joc per primer cop avui en aquest mòbil
  // (jocs-obert): amb la partida del dia s'envia quants segons fa, que una
  // partida feta massa de pressa vol dir que ja se sabia la solució
  // (/trampes al bot). Tornant-hi a estones, compta des de la primera.
  const DIA_AVUI = (() => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date()); } catch (e) { return ''; } })();
  const FITXER = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '') || 'index';
  try {
    let o = JSON.parse(localStorage.getItem('jocs-obert') || '{}');
    if (!o || o.d !== DIA_AVUI || typeof o.t !== 'object') o = { d: DIA_AVUI, t: {} };
    if (!o.t[FITXER]) { o.t[FITXER] = Date.now(); localStorage.setItem('jocs-obert', JSON.stringify(o)); }
  } catch (e) { }
  const segonsObert = () => {
    try {
      const o = JSON.parse(localStorage.getItem('jocs-obert') || '{}');
      const t = o && o.t && o.t[FITXER];
      return t ? Math.round((Date.now() - t) / 1000) : null;
    } catch (e) { return null; }
  };
  try {
    const f = FITXER;
    if (/^[a-z_]+$/.test(f) && /^https?:$/.test(location.protocol)) {
      const a = aparell();
      const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date());
      let v = {}; try { v = JSON.parse(localStorage.getItem('jocs-visites') || '{}'); } catch (e) { }
      if (v.d !== dia || !Array.isArray(v.j)) v = { d: dia, j: [] };
      if (!Array.isArray(v.p)) v.p = [];
      // Cada joc nou del dia era una escriptura al KV (el pla gratuït en deixa
      // 1.000 al dia, entre tothom). Ara la primera visita del dia s'envia de
      // seguida (que ja compta la persona) i els jocs següents s'apunten aquí
      // i s'envien junts, com a molt un cop cada hora.
      if (!v.j.includes(f) && !v.p.includes(f)) v.p.push(f);
      if (v.p.length && (!v.j.length || !(Date.now() - (v.t || 0) < 3600e3))) {
        const envia = v.p.slice();
        v.t = Date.now();
        localStorage.setItem('jocs-visites', JSON.stringify(v));
        fetch(URL_BASE + '/visita', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ a, j: envia[envia.length - 1], js: envia }), keepalive: true })
          .then(r => { if (r.ok) { let w = v; try { w = JSON.parse(localStorage.getItem('jocs-visites')) || v; } catch (e) { }
            w.j = [...new Set([...(w.j || []), ...envia])]; w.p = (w.p || []).filter(x => !envia.includes(x));
            localStorage.setItem('jocs-visites', JSON.stringify(w)); } })
          .catch(() => { });
      } else localStorage.setItem('jocs-visites', JSON.stringify(v));
    }
  } catch (e) { }

  // ---- dins de Telegram ----
  // Quan els jocs s'obren des del boto "Jocs" del bot, Telegram afegeix
  // #tgWebAppData=... a l'adreça de la primera pagina. Alla dins, lliscar el
  // dit cap avall tanca la finestra, i al Sindria, al Ram o al Tetris es just
  // el que fas per jugar. Per aixo, NOMES dins de Telegram, es carrega el seu
  // codi i es desactiva aquell gest (i de passada s'aprofita tota l'alcada).
  // Fora de Telegram no es carrega res de nou. La marca es guarda a
  // sessionStorage perque, en passar de la portada a un joc, l'adreca ja no
  // porta el #tgWebAppData.
  try {
    if (/tgWebAppData/.test(location.hash)) sessionStorage.setItem('jocs-tg', '1');
    if (sessionStorage.getItem('jocs-tg') === '1') {
      const s = document.createElement('script');
      s.src = 'https://telegram.org/js/telegram-web-app.js';
      s.async = true;
      s.onload = () => {
        try {
          const wa = window.Telegram && window.Telegram.WebApp;
          if (!wa) return;
          wa.ready();
          wa.expand();
          if (wa.isVersionAtLeast && wa.isVersionAtLeast('7.7')) wa.disableVerticalSwipes();
        } catch (e) { }
      };
      document.head.appendChild(s);
    }
  } catch (e) { }
  const TEMPS_MAX = 6000;                 // no esperem mai mes de 6 segons

  // Quan una crida falla volem saber per que: no es el mateix que no hi
  // hagi xarxa que no que el servidor ens digui que no. Si un joc encara no
  // es a la llista del Worker, deiem "sense connexio" i era mentida.
  let ultimFall = null;                   // 'xarxa', 'caigut' o 'servidor'
  // 'caigut': el servidor no respon bé (està saturat o s'ha acabat el que deixa
  // fer el pla gratuït de Cloudflare cada dia, i torna 429 o 5xx). No vol dir
  // que la puntuació no valgui: es guarda i s'envia més tard, com sense xarxa.
  const perduda = () => ultimFall === 'xarxa' || ultimFall === 'caigut';

  async function crida(cami, opcions) {
    const aborta = new AbortController();
    const t = setTimeout(() => aborta.abort(), TEMPS_MAX);
    try {
      const r = await fetch(URL_BASE + cami, { ...opcions, signal: aborta.signal });
      if (r.ok) { ultimFall = null; return await r.json(); }
      ultimFall = r.status === 429 || r.status >= 500 ? 'caigut' : 'servidor';
      return null;
    } catch {
      ultimFall = 'xarxa';                // sense connexio: qui crida ja ho gestiona
      return null;
    } finally {
      clearTimeout(t);
    }
  }

  // La portada demana els rècords de tots els jocs i la classificació cada
  // vegada que s'obre, i s'obre cada vegada que es torna d'un joc. Durant el
  // concurs de Nadal això va arribar a la meitat del que el pla gratuït de
  // Cloudflare deixa llegir cada dia. Ara es recorda el que ha respost 20
  // segons (en aquesta pestanya), i s'oblida en enviar una puntuació.
  const DESADA_MS = 20e3;
  async function cridaDesada(cami) {
    const k = 'jocs-desat:' + cami;
    try { const e = JSON.parse(sessionStorage.getItem(k) || 'null'); const ara = Date.now();
      if (e && ara >= e.t && ara - e.t < DESADA_MS) return e.v; } catch (e) { }
    const v = await crida(cami);
    if (v) try { sessionStorage.setItem(k, JSON.stringify({ t: Date.now(), v })); } catch (e) { }
    return v;
  }
  function oblidaDesades() {
    try { for (const k of Object.keys(sessionStorage)) if (k.startsWith('jocs-desat:')) sessionStorage.removeItem(k); } catch (e) { }
  }

  const avisFall = () => '<div style="color:#888;font-size:12px">' + (ultimFall === 'servidor'
    ? 'Aquest joc encara no és a la llista de rècords compartits.<br>El rècord s\'ha desat només en aquest mòbil.'
    : 'Sense connexió: rècord desat només aquí') + '</div>';

  // Les puntuacions que no s'han pogut enviar per falta de cobertura es
  // guarden aquí i s'envien soles més tard: en obrir qualsevol joc o la
  // portada, i quan el mòbil torna a tenir xarxa. L'usuari va acabar la Gofra
  // sense cobertura i no li va comptar per a la competició del dia. Si el
  // servidor diu que no (un dia ja tancat, un joc que no coneix), es llença.
  // Tornar a enviar la del dia no fa mal: el Worker només compta la primera
  // de cada inicials.
  //
  // Les partides del dia s'hi apunten així que s'acaben, abans de demanar res,
  // i no en surten fins que el servidor respon. Abans, si acabaves i tancaves
  // l'app sense prémer D'ACORD al quadre de les inicials (o amb poca
  // cobertura, abans que sortís), no s'enviava mai: la portada deia ✓ FET,
  // però a la lliga era com no haver-hi jugat.
  const CLAU_PENDENTS = 'jocs-pendents', TRES_DIES = 3 * 864e5;
  const esDelDia = joc => /_dia\//.test(joc);
  const pendents = () => { try { const l = JSON.parse(localStorage.getItem(CLAU_PENDENTS) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } };
  const desaPendents = l => { try { localStorage.setItem(CLAU_PENDENTS, JSON.stringify(l.slice(-30))); } catch (e) { } };
  // n pot ser buit en una del dia: encara no hi ha inicials en aquest mòbil,
  // i s'enviarà amb les primeres que s'hi posin. m: es va deixar a mitges
  // (vegeu perAra); si n'hi ha l'acabada, mana sempre l'acabada.
  function guardaPendent(joc, n, punts, s, m) {
    if (!n && !esDelDia(joc)) return;
    let l = pendents();
    if (m && l.some(x => x.joc === joc && !x.m)) return;
    if (!m && esDelDia(joc)) { treuMitges(joc); l = l.filter(x => !(x.joc === joc && x.m)); }
    const ja = l.find(x => x.joc === joc && x.n === n);
    if (!ja) l.push({ joc, n, punts, s, t: Date.now(), ...(m ? { m: 1 } : {}) });
    else if (ja.punts < punts) { ja.punts = punts; ja.s = s; ja.t = Date.now(); }
    desaPendents(l);
  }
  const treuPendent = (joc, n, punts) => desaPendents(pendents().filter(x => !(x.joc === joc && x.n === n && x.punts <= punts)));

  // Les del dia que aquest mòbil ja ha enviat, i amb quines inicials
  // ({joc: inicials}). Si s'han enviat soles, en tornar a obrir el joc no s'han
  // de tornar a demanar les inicials, ni s'ha de dir que «avui ja hi havies
  // jugat, potser des d'un altre mòbil».
  const CLAU_ENVIADES = 'jocs-enviades';
  const enviades = () => { try { const e = JSON.parse(localStorage.getItem(CLAU_ENVIADES) || '{}'); return e && typeof e === 'object' ? e : {}; } catch (e) { return {}; } };
  function apuntaEnviada(joc, n) {
    const e = enviades(); e[joc] = n;
    for (const k of Object.keys(e)) if (!(Date.now() - Date.parse(k.split('/')[1]) < TRES_DIES)) delete e[k];
    try { localStorage.setItem(CLAU_ENVIADES, JSON.stringify(e)); } catch (er) { }
  }

  // A les del dia hi va el número del mòbil i quanta estona fa que és obert
  // (/trampes). El cos va com a text: així el navegador no ha de demanar permís
  // abans (una petició menys), i el Worker el llegeix igual. Amb keepalive,
  // l'enviament s'acaba encara que es tanqui la pàgina a mig fer.
  const TEXT = 'text/plain;charset=UTF-8';
  const cosDe = (joc, n, punts, s, m) => JSON.stringify(esDelDia(joc) ? { nom: n, punts, a: aparell(), s: s == null ? null : s, ...(m ? { m: 1 } : {}) } : { nom: n, punts });
  // D'una en una: el servidor mira si ja hi has jugat i després ho apunta, i
  // dues alhora amb les mateixes inicials hi sortirien dos cops.
  let cua = Promise.resolve();
  const posta = (joc, n, punts, s, m) => (cua = cua.then(() => crida('/records/' + joc,
    { method: 'POST', headers: { 'Content-Type': TEXT }, body: cosDe(joc, n, punts, s, m), keepalive: true })));

  const enMarxa = new Set();              // les del dia que aquesta pàgina està acabant o enviant ara mateix
  let balisa = { joc: '', t: 0 };         // l'última enviada en marxar (enviaEnMarxar)
  async function enviaPost(joc, n, punts) {
    const dia = esDelDia(joc);
    let s = null, meva = false, sola = false;
    if (dia) {
      // si es tanca l'app a mig enviar, ja s'enviarà. Els segons són els de
      // quan es va acabar, no els d'ara.
      s = segonsObert(); guardaPendent(joc, n, punts, s);
      const x = pendents().find(y => y.joc === joc && y.n === n); if (x) s = x.s;
      meva = enviades()[joc] === n;        // aquest mòbil ja l'havia enviat amb aquestes inicials
      apuntaEnviada(joc, n);
      sola = !enMarxa.has(joc); enMarxa.add(joc);
      // acabada d'enviar en marxar de l'app: que el servidor tingui temps
      // d'apuntar-la, que si les dues arribessin alhora hi sortiries dos cops
      if (balisa.joc === joc && Date.now() - balisa.t < 3000) await new Promise(ok => setTimeout(ok, 3000));
    }
    const r = await posta(joc, n, punts, s);
    if (!r && perduda()) guardaPendent(joc, n, punts, s);
    else if (dia) treuPendent(joc, n, punts);
    if (sola) enMarxa.delete(joc);
    if (r) {
      oblidaDesades();                     // la classificació i els rècords ja han canviat
      if (r.repetida && meva) r.meva = true;
    }
    return r;
  }
  let reintentant = false;
  async function reintenta() {
    if (reintentant) return; reintentant = true;
    try {
      passaMitges();
      for (const x of pendents()) {
        if (enMarxa.has(x.joc)) continue;    // és la que s'està acabant ara mateix
        if (Date.now() - x.t > TRES_DIES) { desaPendents(pendents().filter(y => y !== x && !(y.joc === x.joc && y.n === x.n))); continue; }
        const n = x.n || nom();
        if (!n) continue;                    // encara no hi ha inicials
        // (una de deixada a mitges no hi va: si encara s'acaba, s'ha d'enviar)
        if (esDelDia(x.joc) && !x.m) apuntaEnviada(x.joc, n);
        const r = await posta(x.joc, n, x.punts, x.s, x.m);
        if (!r && perduda()) break;          // encara sense xarxa o el servidor no respon: ja ho tornarem a provar
        if (r) oblidaDesades();
        desaPendents(pendents().filter(y => !(y.joc === x.joc && y.n === x.n && y.punts === x.punts)));
        // la portada torna a demanar la classificació, que ja ha canviat
        if (r) try { dispatchEvent(new CustomEvent('jocs-enviada', { detail: x.joc })); } catch (e) { }
      }
    } finally { reintentant = false; }
  }
  // Si es marxa de l'app amb el quadre de les inicials obert (o abans que
  // surti), la del dia s'envia ara mateix amb les inicials de sempre. Si no, no
  // arribaria fins que tornessis a obrir l'app, i la d'un diumenge al vespre ja
  // faria tard per a la lliga. Si les estaves canviant, no s'envia encara.
  let esperen = null;                     // {joc, n, punts, s} mentre no s'ha enviat
  // Els jocs ho criden així que s'acaba la partida del dia, abans de l'animació
  // del final: si es tanca l'app en aquell moment, tampoc no es perd.
  function apunta(joc, punts) {
    if (!esDelDia(joc) || !(punts >= 0)) return;
    const n = nom(), s = segonsObert();
    guardaPendent(joc, n, punts, s);
    enMarxa.add(joc);                    // el quadre del final d'aquesta pàgina ja se n'ocupa
    esperen = { joc, n, punts, s };
  }
  function enviaEnMarxar() {
    const x = esperen;
    if (!x || !x.n || !navigator.sendBeacon) return;
    const camp = document.getElementById('rec-nom');
    if (camp && camp.value.toUpperCase() !== x.n) return;
    try {
      if (!navigator.sendBeacon(URL_BASE + '/records/' + x.joc, new Blob([cosDe(x.joc, x.n, x.punts, x.s)], { type: TEXT }))) return;
    } catch (e) { return; }
    esperen = null; balisa = { joc: x.joc, t: Date.now() };
    apuntaEnviada(x.joc, x.n);
  }
  addEventListener('pagehide', enviaEnMarxar);
  setTimeout(reintenta, 1500);
  // i quan torna la cobertura, o quan es torna a l'app sense tornar-la a carregar
  addEventListener('online', () => setTimeout(reintenta, 1000));
  document.addEventListener('visibilitychange', () => { if (document.hidden) enviaEnMarxar(); else setTimeout(reintenta, 1000); });
  addEventListener('pageshow', e => { if (e.persisted) setTimeout(reintenta, 1000); });

  // ===== LES QUE ES QUEDEN A MITGES =====
  // Una partida del dia que no s'acabava abans de mitjanit es perdia sencera:
  // l'endemà ja no es pot continuar, i una Impremta de mitja hora no comptava
  // per a res. L'usuari va voler que comptessin els punts que s'hi portaven.
  // Els jocs on els punts es van sumant (La Impremta, El Xifres, Les Lletres,
  // L'Abecedari, Les Quatre Colles, El Poble del Dia i La Botifarra) ho diuen
  // cada cop que es desen (perAra), i arriben a la taula per dos camins:
  //  - en sortir del joc s'envien al Worker (/mitges), que se'ls guarda a part
  //    i l'endemà, abans de dir qui va guanyar i de tancar la setmana, hi posa
  //    els de qui no l'ha acabada. No fan cap nosa: la pots acabar igual;
  //  - l'endemà, en obrir qualsevol joc o la portada, també els envia aquest
  //    mòbil, per si en sortir no hi havia cobertura.
  const CLAU_MITGES = 'jocs-mitges';       // {joc: {p: punts, e: els últims enviats}}
  const diaAra = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } };
  const diaDe = joc => joc.split('/')[1] || '';
  const mitges = () => { try { const m = JSON.parse(localStorage.getItem(CLAU_MITGES) || '{}'); return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; } catch (e) { return {}; } };
  const desaMitges = m => { try { localStorage.setItem(CLAU_MITGES, JSON.stringify(m)); } catch (e) { } };
  const obertes = new Set();               // les que s'estan jugant en aquesta pàgina
  function perAra(joc, punts) {
    if (!esDelDia(joc) || !(punts > 0) || enMarxa.has(joc) || enviades()[joc]) return;
    obertes.add(joc);
    const m = mitges();
    if (m[joc] && m[joc].p === punts) return;
    m[joc] = { ...m[joc], p: punts }; desaMitges(m);
  }
  function treuMitges(joc) {
    obertes.delete(joc);
    const m = mitges(); if (m[joc]) { delete m[joc]; desaMitges(m); }
  }
  // les d'un altre dia ja no es poden acabar: a la llista de pendents. La que
  // encara és oberta aquí (passada la mitjanit), que l'acabin.
  function passaMitges() {
    const avui = diaAra(), m = mitges();
    const velles = Object.keys(m).filter(j => diaDe(j) < avui && !obertes.has(j)).map(j => [j, m[j].p]);
    if (!velles.length) return;
    for (const [j] of velles) delete m[j];
    desaMitges(m);
    for (const [j, p] of velles) if (Date.now() - Date.parse(diaDe(j)) < TRES_DIES) guardaPendent(j, nom(), p, null, 1);
  }
  function enviaMitges() {
    const n = nom();
    if (!n || !obertes.size || !navigator.sendBeacon) return;
    const avui = diaAra(), m = mitges(); let canvi = false;
    for (const joc of obertes) {
      const x = m[joc];
      if (!x || x.e === x.p || diaDe(joc) !== avui) continue;
      try {
        if (navigator.sendBeacon(URL_BASE + '/mitges/' + joc, new Blob([cosDe(joc, n, x.p, null)], { type: TEXT }))) { x.e = x.p; canvi = true; }
      } catch (e) { }
    }
    if (canvi) desaMitges(m);
  }
  // després dels de cada joc, que en sortir encara desen l'últim que has fet
  addEventListener('load', () => {
    addEventListener('pagehide', enviaMitges);
    document.addEventListener('visibilitychange', () => { if (document.hidden) enviaMitges(); });
  });

  const avisPendent = () => '<div style="color:#ffb05a;font-size:12px">' + (ultimFall === 'caigut'
    ? 'El servidor dels rècords no respon ara mateix: la partida s\'ha guardat i s\'enviarà sola a la taula més tard.'
    : 'Sense connexió: la partida s\'ha guardat i s\'enviarà sola a la taula quan tornis a tenir cobertura.') + '</div>';

  const avisRepetida = () => '<div style="color:#ffb05a;font-size:12px">Avui ja hi havies jugat amb aquestes inicials,' +
    ' potser des d\'un altre mòbil. Només compta la primera partida del dia.</div>';

  const local = joc => parseInt(localStorage.getItem('best_' + joc) || '0', 10);
  // alguns jocs guardaven el record amb un altre nom; no el volem perdre
  const migra = (joc, clauAntiga) => {
    if (!clauAntiga) return;
    const vell = localStorage.getItem(clauAntiga);
    if (vell && !localStorage.getItem('best_' + joc)) localStorage.setItem('best_' + joc, vell);
  };
  const desaLocal = (joc, punts) => {
    if (punts > local(joc)) localStorage.setItem('best_' + joc, punts);
  };

  // les inicials es recorden d'una partida a l'altra
  const nom = () => localStorage.getItem('jugador') || '';
  const desaNom = n => localStorage.setItem('jugador', n);

  // ---- finestreta per demanar les inicials ----
  function demanaNom(titol = 'RÈCORD!', text = 'Entres a la taula dels 10 millors') {
    return new Promise(resolve => {
      const fons = document.createElement('div');
      fons.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.85);z-index:9999;' +
        'display:flex;align-items:center;justify-content:center;font-family:monospace';
      fons.innerHTML =
        '<div style="text-align:center;color:#fff;border:1px solid #666;border-radius:10px;' +
        'padding:20px 24px;background:#000;max-width:80%">' +
        '<div style="color:#ff0;font-size:18px;margin-bottom:4px">' + titol + '</div>' +
        '<div style="font-size:13px;color:#aaa;margin-bottom:14px">' + text + '</div>' +
        '<input id="rec-nom" maxlength="3" autocomplete="off" ' +
        'style="width:110px;height:auto;box-sizing:content-box;font:bold 30px monospace;' +
        'text-align:center;text-transform:uppercase;' +
        'letter-spacing:.2em;background:#111;color:#ff0;border:1px solid #666;border-radius:6px;padding:6px">' +
        // width i height han d'anar aqui si o si: cada joc te una regla
        // button{width:NNpx;height:NNpx} per als seus controls i, si no li
        // posem la nostra, tambe agafa aquest boto i el text se'n surt.
        '<div style="margin-top:14px"><button id="rec-ok" ' +
        'style="width:auto;height:auto;min-width:0;box-sizing:content-box;line-height:normal;' +
        'font:16px monospace;background:#111;color:#fff;border:1px solid #777;' +
        'border-radius:8px;padding:8px 22px">D\'ACORD</button></div></div>';
      document.body.appendChild(fons);

      const camp = fons.querySelector('#rec-nom');
      camp.value = nom();
      setTimeout(() => { try { camp.focus(); camp.select(); } catch {} }, 50);

      const tanca = () => {
        const n = (camp.value || 'AAA').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'AAA';
        desaNom(n);
        fons.remove();
        resolve(n);
      };
      // Si aquesta tecla arriba fins al joc, com que la partida ja es
      // "over", el fa comencar de nou en silenci mentre encara esperem
      // la resposta del Worker: quan arriba, torna a pintar el quadre
      // final pero el joc ja ha reiniciat per sota i cap tecla ni clic
      // hi torna a fer res.
      fons.addEventListener('keydown', e => e.stopPropagation());
      fons.querySelector('#rec-ok').addEventListener('click', tanca);
      camp.addEventListener('keydown', e => { if (e.key === 'Enter') tanca(); });
    });
  }

  // ---- el so, i el boto per apagar-lo ----
  // Vint dels vint-i-un jocs fan soroll i no hi havia manera de callar-los des
  // del joc: o baixaves el volum del telefon o res. Al llit o amb gent al
  // costat, aixo vol dir no jugar-hi.
  //
  // Cada joc es munta el so a la seva manera (uns en diuen MG i AC, altres
  // master i audioCtx, i el del Tetris es dins d'una funcio tancada), pero
  // tots fan el mateix: es fan un volum general i el connecten a la sortida
  // del navegador. Aixi que en comptes de tocar els vint-i-un fitxers,
  // aqui ens posem al mig: tot el que es connecti a la sortida passa abans
  // per un volum nostre, i apagar el so es posar-lo a zero.
  //
  // A zero i no aturant el rellotge del so (suspend): amb el rellotge aturat,
  // els sorolls que el joc va programant mentrestant s'amunteguen tots a la
  // mateixa hora i, en tornar a engegar, sonen tots de cop.
  const CLAU_SO = 'jocs-so';
  let soActiu = true;
  try { soActiu = localStorage.getItem(CLAU_SO) !== '0'; } catch (e) { }
  const volums = [];                      // un per cada joc que faci soroll

  function volumGeneral(ctx) {
    if (!ctx.__volumJocs) {
      const g = ctx.createGain();
      g.gain.value = soActiu ? 1 : 0;
      connectaOriginal.call(g, ctx.destination);
      ctx.__volumJocs = g;
      volums.push(g);
      // El boto surt quan el joc fa el primer soroll, no abans: el Tetris no
      // en fa cap i seria mentida oferir-li un boto per callar-lo.
      demanaBotoSo();
    }
    return ctx.__volumJocs;
  }

  // Es fa un cop per pagina, abans que el joc arrenqui: el records.js es
  // carrega sempre abans del codi del joc.
  let connectaOriginal = null;
  try {
    connectaOriginal = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (desti, ...resta) {
      // nomes ens interessa qui es connecta a la sortida; la resta de
      // connexions entre nodes (i les que van a un parametre) no les toquem
      if (desti && desti.context && desti === desti.context.destination) {
        connectaOriginal.call(this, volumGeneral(desti.context), ...resta);
        return desti;                     // el connect() torna sempre on li han dit
      }
      return connectaOriginal.call(this, desti, ...resta);
    };
  } catch (e) {
    connectaOriginal = null;              // navegador sense Web Audio: res a fer
  }

  function posaSo(actiu) {
    soActiu = !!actiu;
    for (const g of volums) g.gain.value = soActiu ? 1 : 0;
    try { localStorage.setItem(CLAU_SO, soActiu ? '1' : '0'); } catch (e) { }
    const b = document.getElementById('rec-so');
    if (b) pintaBotoSo(b);
  }
  function pintaBotoSo(b) {
    b.textContent = soActiu ? '🔊' : '🔇';
    b.style.color = soActiu ? '#aaa' : '#f66';
    b.style.borderColor = soActiu ? '#555' : '#a44';
    b.setAttribute('aria-label', soActiu ? 'Apagar el so' : 'Engegar el so');
    b.setAttribute('title', soActiu ? 'Apagar el so' : 'Engegar el so');
  }

  // ---- el boto de pausa, al marcador de tots els jocs ----
  // Al mobil no hi havia manera d'aturar una partida: la pausa nomes anava
  // amb la tecla P i al telefon no hi ha teclat. Si et trucaven, o perdies la
  // partida o havies de sortir. Aquest boto es posa sol al marcador de tots
  // els jocs i fa exactament el mateix que prement la P: la pausa de cada joc
  // ja esta feta i provada, aqui nomes la disparem.
  function posaBotoPausa() {
    // gairebe tots tenen el marcador a #hud; l'Asteroids, que es a pantalla
    // completa, l'hi diu #h
    const hud = document.getElementById('hud') || document.getElementById('h');
    if (!hud || document.getElementById('rec-pausa')) return;
    // si el joc ja en porta un de seu (el Tetris), no n'hi posem un segon
    for (const b of hud.querySelectorAll('button')) {
      if (/[⏸▶]/.test(b.textContent)) return;
    }
    const b = document.createElement('button');
    b.id = 'rec-pausa';
    b.type = 'button';
    b.textContent = '❚❚';
    b.setAttribute('aria-label', 'Pausa');
    // width i height han d'anar aqui si o si: cada joc te una regla
    // button{width:NNpx;height:NNpx} per als seus controls i tambe agafaria
    // aquest boto, que quedaria enorme al mig del marcador.
    b.setAttribute('style',
      'width:auto;height:auto;min-width:0;box-sizing:content-box;line-height:1;' +
      'font:11px monospace;background:transparent;color:#aaa;' +
      'border:1px solid #555;border-radius:6px;padding:5px 5px;' +
      'flex-shrink:0;cursor:pointer;font-family:monospace');
    b.addEventListener('click', () => {
      // uns jocs miren e.code==='KeyP' i altres e.key==='p': hi posem tots dos
      document.dispatchEvent(new KeyboardEvent('keydown',
        { code: 'KeyP', key: 'p', bubbles: true }));
    });
    // al costat del boto de tornar, si n'hi ha; si no, al principi del marcador
    const back = hud.querySelector('#back');
    if (back && back.parentNode === hud) hud.insertBefore(b, back.nextSibling);
    else hud.insertBefore(b, hud.firstChild);
  }

  // ---- sense el quadre de color en tocar ----
  // El navegador del mòbil pinta un quadre blavós a sobre del que toques, i
  // de vegades s'hi queda: a L'Estel, tocant una punta, sortia un rectangle
  // gros a sobre de l'estel (ho va veure l'usuari). Cap joc no el necessita:
  // els botons ja canvien de color sols.
  try {
    const s = document.createElement('style');
    s.textContent = '*{-webkit-tap-highlight-color:transparent}';
    (document.head || document.documentElement).appendChild(s);
  } catch (e) {}

  // ---- el fons fosc o clar ----
  // L'usuari ho va demanar al Trencaclosques (sobre el fons fosc costava de
  // veure les peces) i després per a tots els jocs del dia i de paraules.
  // Cada joc que el vol crida Records.tema(fn): surt un botó ◐ al marcador,
  // al costat dels de pausa i so, i la tria val per a tots aquests jocs alhora
  // (jocs-tema). El joc posa els seus colors clars a body.clar (i, si dibuixa
  // en un llenç, els canvia a fn, que es crida en començar i a cada canvi).
  let temaClar = false;
  try { temaClar = localStorage.getItem('jocs-tema') === 'clar'; } catch (e) {}
  // de seguida, que el fons no surti fosc un moment abans de tornar-se clar
  // (als jocs que no tenen colors clars, la classe no fa res)
  if (temaClar) document.documentElement.classList.add('clar');
  const fnsTema = [];
  function aplicaTema() {
    document.documentElement.classList.toggle('clar', temaClar);
    if (document.body) document.body.classList.toggle('clar', temaClar);
    const b = document.getElementById('rec-tema');
    if (b) { b.textContent = temaClar ? '☾' : '◐'; b.setAttribute('aria-label', temaClar ? 'Fons fosc' : 'Fons clar'); }
    for (const f of fnsTema) { try { f(temaClar); } catch (e) {} }
  }
  function posaBotoTema() {
    const hud = document.getElementById('hud') || document.getElementById('h');
    if (!hud || document.getElementById('rec-tema')) return;
    const b = document.createElement('button');
    b.id = 'rec-tema';
    b.type = 'button';
    b.title = 'Fons fosc o clar';
    // com els de pausa i so: la regla button{} del joc no l'ha de fer gros
    b.setAttribute('style',
      'width:auto;height:auto;min-width:0;box-sizing:content-box;line-height:1;' +
      'font:11px monospace;background:transparent;color:#aaa;' +
      'border:1px solid #555;border-radius:6px;padding:5px 5px;' +
      'flex-shrink:0;cursor:pointer;font-family:monospace');
    b.addEventListener('click', e => {
      e.stopPropagation();
      temaClar = !temaClar;
      try { localStorage.setItem('jocs-tema', temaClar ? 'clar' : 'fosc'); } catch (e2) {}
      aplicaTema();
    });
    const davant = document.getElementById('rec-so') || document.getElementById('rec-pausa') || hud.querySelector('#back');
    if (davant && davant.parentNode === hud) hud.insertBefore(b, davant.nextSibling);
    else hud.insertBefore(b, hud.firstChild);
    aplicaTema();
    ajusta();
  }
  // el que és igual a tots els jocs: la línia d'ajuda, el rècord groc del
  // marcador (en groc sobre blanc no es llegeix) i els botonets de dalt
  const CSS_CLAR =
    'html.clar #wrap>small{color:#555!important}' +
    'html.clar #wrap>small b{color:#222!important}' +
    'html.clar #hud span[style*="#ff0"],html.clar #hud span[style*="#ff0"] b{color:#9a6400!important}' +
    'html.clar #back,html.clar #rec-pausa,html.clar #rec-so,html.clar #rec-tema{color:#444!important;border-color:#999!important}';
  function tema(fn) {
    if (fn) fnsTema.push(fn);
    if (!document.getElementById('rec-tema-css')) {
      const s = document.createElement('style'); s.id = 'rec-tema-css'; s.textContent = CSS_CLAR;
      (document.head || document.documentElement).appendChild(s);
    }
    const posa = () => { posaBotoTema(); aplicaTema(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', posa, { once: true });
    else posa();
    return temaClar;
  }

  // el boto del so, just despres del de pausa
  function posaBotoSo() {
    const hud = document.getElementById('hud') || document.getElementById('h');
    if (!hud || !connectaOriginal || document.getElementById('rec-so')) return;
    // Aixo abans posava flexWrap='wrap' aqui mateix i s'hi quedava per sempre:
    // el marcador baixava de linia en comptes de sortir-se'n, pero es quedava
    // partit i menjant camp de joc. Ara qui mana es l'ajustaMarcador, que
    // primer prova d'encongir la lletra i nomes deixa que es parteixi si ni
    // aixi hi cap.
    const b = document.createElement('button');
    b.id = 'rec-so';
    b.type = 'button';
    // mateix motiu que al de pausa: la regla button{width:NNpx} del joc
    // tambe agafaria aquest, i quedaria enorme
    b.setAttribute('style',
      'width:auto;height:auto;min-width:0;box-sizing:content-box;line-height:1;' +
      'font:11px monospace;background:transparent;' +
      'border:1px solid #555;border-radius:6px;padding:5px 5px;' +
      'flex-shrink:0;cursor:pointer;font-family:monospace');
    pintaBotoSo(b);
    b.addEventListener('click', e => { e.stopPropagation(); posaSo(!soActiu); });
    const pausa = document.getElementById('rec-pausa');
    if (pausa && pausa.parentNode === hud) hud.insertBefore(b, pausa.nextSibling);
    else {
      const back = hud.querySelector('#back');
      if (back && back.parentNode === hud) hud.insertBefore(b, back.nextSibling);
      else hud.insertBefore(b, hud.firstChild);
    }
  }
  function ajusta() { ajustaTot(); }
  function demanaBotoSo() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', posaBotoSo, { once: true });
    } else {
      posaBotoSo();
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => { posaBotoPausa(); ajusta(); });
  } else {
    posaBotoPausa(); ajusta();
  }

  // ---- el marcador a les pantalles estretes ----
  // Amb els dos botons nous, a 320 px el marcador de catorze jocs ja no cabia
  // en una linia i baixava de linia: onze pixels menys de joc, i abans de
  // posar-los-hi no li passava a cap. El que hi sobra es el "← Tornar", que
  // ocupa 76 px a tot arreu; a les pantalles estretes n'hi ha prou amb la
  // fletxa. Es diu igual per a qui ho llegeixi en veu alta.
  const ESTRETA = 380;
  function ajustaTornar() {
    const hud = document.getElementById('hud') || document.getElementById('h');
    const back = hud && hud.querySelector('#back');
    if (!back) return;
    if (back.dataset.textLlarg === undefined) back.dataset.textLlarg = back.textContent;
    const estreta = window.innerWidth <= ESTRETA;
    const vol = estreta ? '←' : back.dataset.textLlarg;
    if (back.textContent !== vol) back.textContent = vol;
    back.setAttribute('aria-label', 'Tornar al menú');
    back.setAttribute('title', 'Tornar al menú');
  }

  // Nomes amb la fletxa encara no n'hi havia prou: el marcador de punts creix
  // durant la partida i el del Defender, amb cinc xifres, tornava a partir-se.
  // Com que cada joc ensenya coses diferents i els numeros creixen mentre
  // jugues, en comptes d'anar mida per mida a cada joc, aqui s'encongeix la
  // lletra del marcador fins que hi cap, i para de seguida que hi cap.
  // Mirava si dos retols havien quedat a alcades diferents. Aixo nomes passa
  // si el marcador pot baixar de linia, i cap no pot: tots son display:flex
  // sense flex-wrap. El que passa de debo es que es parteix el text de DINS
  // d'un retol ("PUNTS" a dalt i "999999" a sota): el marcador creix d'alt,
  // menja camp de joc i cap germa no s'ha mogut, aixi que no ho veiem mai i
  // la lletra no s'encongia. Al Defender, amb sis xifres, el marcador passava
  // de 38 a 52 px.
  // Ara s'obliga el marcador a una sola ratlla i es mira si el que hi ha a
  // dins es mes ample del que hi cap, que aixo si que es veu.
  function nocap(hud) {
    return hud.scrollWidth > hud.clientWidth + 1;
  }
  function ajustaMarcador() {
    const hud = document.getElementById('hud') || document.getElementById('h');
    if (!hud) return;
    if (hud.dataset.midaBase === undefined) {
      hud.dataset.midaBase = parseFloat(getComputedStyle(hud).fontSize) || 12;
    }
    const base = parseFloat(hud.dataset.midaBase);
    hud.style.gap = window.innerWidth <= ESTRETA ? '3px' : '';
    // no baixem de 10px: mes petit no es llegeix, i si ni aixi hi cap val
    // mes que baixi de linia que no pas que no es vegi
    const abans = hud.style.fontSize;
    // Una sola ratlla mentre es mesura: ni els retols es parteixen pel mig
    // (white-space) ni en baixa cap a sota (flex-wrap). Aixi el que no hi cap
    // sobresurt, i sobresortir si que es pot mesurar.
    hud.style.whiteSpace = 'nowrap';
    hud.style.flexWrap = 'nowrap';
    for (let mida = base; mida >= 10; mida -= 0.5) {
      hud.style.fontSize = mida >= base ? '' : mida + 'px';
      if (!nocap(hud)) break;
    }
    // Si ni a 10 px hi cap, val mes que es parteixi que no pas que se'n vagi
    // fora de la pantalla i no es pugui llegir.
    if (nocap(hud)) { hud.style.whiteSpace = ''; hud.style.flexWrap = 'wrap'; }
    // Si la lletra ha canviat, el marcador te una altra alcada. Hi ha jocs que
    // col·loquen el tauler a partir d'aquesta alcada (el Tetris ho fa al seu
    // resizeCanvas), i s'han d'assabentar del canvi.
    if (hud.style.fontSize !== abans) dispatchEvent(new Event('resize'));
  }
  function ajustaTot() { ajustaTornar(); ajustaMarcador(); }
  addEventListener('resize', ajustaTot);
  // els numeros creixen mentre jugues, aixi que s'ha de repassar de tant en
  // tant; llegir quatre rectangles cada segon i mig no costa res
  setInterval(ajustaMarcador, 1500);

  // ---- el peu del final de partida ----
  // Fins ara, en acabar la partida nomes podies tornar a jugar: per anar al
  // menu havies de comencar una partida i fer enrere. Aixo posa el boto del
  // menu al mateix quadre. Es un enllac i no un <button> a posta: cada joc te
  // la seva regla button{width:NNpx} i ens el faria petit.
  const ESTIL_MENU = 'display:inline-block;font:13px monospace;color:#ddd;' +
    'text-decoration:none;background:#111;border:1px solid #777;border-radius:8px;' +
    'padding:8px 14px;white-space:nowrap';
  function peuFinal(text = 'o toca la pantalla per tornar a jugar') {
    return '<div style="margin-top:12px;display:flex;gap:10px;justify-content:center;' +
      'align-items:center;flex-wrap:wrap">' +
      '<a href="index.html" data-menu-jocs="1" style="' + ESTIL_MENU + '">← MENÚ</a>' +
      '<small style="font-size:12px;color:#aaa">' + text + '</small></div>';
  }
  // Els jocs escolten el clic a tot el quadre per tornar a jugar. Si no
  // l'aturem aqui, tocar el boto del menu tambe els el dispararia.
  document.addEventListener('click', e => {
    const a = e.target && e.target.closest && e.target.closest('a[data-menu-jocs]');
    if (a) e.stopPropagation();
  }, true);

  // ---- la taula en entrar al joc ----
  // Com les maquines de debo, que mentre no hi jugava ningu anaven ensenyant
  // qui manava. Es tanca sola de seguida i tambe al primer toc, i mentrestant
  // el joc queda en pausa perque no perdis vides mirant-la. Si no hi ha
  // records o no s'hi pot connectar, no la ensenya: no fem esperar per res.
  // `altres`, per als jocs que tenen mes d'una taula (la partida del dia i
  // la de sempre): una llista de [titol, joc] i les ensenya totes, cadascuna
  // amb el seu titol. Si no, nomes la del joc, com sempre.
  async function pantallaInicial(joc, pausa, continua, altres) {
    if (typeof pausa === 'function') { try { pausa(); } catch {} }
    const fons = document.createElement('div');
    fons.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:9997;' +
      'display:flex;align-items:center;justify-content:center;font-family:monospace;text-align:center';
    fons.innerHTML = '<div style="color:#fff;max-width:86%">' +
      '<div style="color:#ff0;font-size:20px;letter-spacing:.16em;margin-bottom:12px">RÈCORDS</div>' +
      '<div class="rec-taula" style="color:#888;font-size:12px">…</div>' +
      '<div class="rec-peu" style="font-size:12px;color:#aaa;margin-top:14px">&nbsp;</div></div>';
    document.body.appendChild(fons);

    let tancat = false;
    const tanca = () => {
      if (tancat) return;
      tancat = true;
      fons.remove();
      document.removeEventListener('keydown', perTecla, true);
      if (typeof continua === 'function') { try { continua(); } catch {} }
    };
    // la tecla que la tanca no ha de disparar ni saltar dins del joc
    const perTecla = e => { e.stopPropagation(); tanca(); };
    // I el dit tampoc: el quadre es tanca en posar el dit, i en aixecar-lo el
    // mobil fa un «clic» a sobre del que ha quedat a sota. A L'Abecedari
    // queia just sobre COMENÇA i la roda d'avui començava sola, sense deixar
    // triar la dificil. Aquell clic es llença.
    const perDit = () => {
      const llenca = e => { e.preventDefault(); e.stopPropagation(); };
      document.addEventListener('click', llenca, true);
      setTimeout(() => document.removeEventListener('click', llenca, true), 700);
      tanca();
    };
    fons.addEventListener('pointerdown', perDit);
    document.addEventListener('keydown', perTecla, true);
    const sostre = setTimeout(tanca, 7000);      // per si la xarxa va lenta

    const taules = altres || [[null, joc]];
    const llistes = await Promise.all(taules.map(([, j]) => crida('/records/' + j)));
    if (tancat) return;
    if (!llistes.some(l => l && l.length)) { clearTimeout(sostre); tanca(); return; }
    fons.querySelector('.rec-taula').innerHTML = taules.map(([titol], i) =>
      (titol ? '<div style="color:#ffe08a;font-size:13px;margin:10px 0 4px">' + titol + '</div>' : '') +
      taulaHTML(llistes[i], null, taules[i][1])).join('');
    fons.querySelector('.rec-peu').textContent = 'toca per començar';
    clearTimeout(sostre);
    setTimeout(tanca, 3500);
  }

  // ---- taula dels 10 millors ----
  // destacat: la partida que acabes de fer, que surt en groc. Nomes una fila:
  // la de la posicio que diu el Worker. Buscant-la per inicials i punts, si ja
  // hi tenies una partida igual (CRE 101 i CRE 101 al Boles), sortien totes
  // dues en groc i semblava que s'hagues apuntat dues vegades.
  // Com s'escriu la puntuacio d'una taula. Gairebe sempre, el numero; pero al
  // Trencaclosques el que compta es el temps, i la puntuacio (3.600 menys els
  // segons) no deia res a ningu: alla surt «3:12». Cada joc hi apunta el seu.
  const formats = {};
  const formatDe = joc => { for (const k in formats) if (joc && String(joc).startsWith(k)) return formats[k]; return null; };
  const escriu = (joc, p) => { const f = formatDe(joc); return f ? f(p) : p; };

  function taulaHTML(llista, destacat, joc) {
    if (!llista || !llista.length) return '<div style="color:#888;font-size:12px">Encara no hi ha cap rècord</div>';
    // els empats comparteixen el número (tres a 5 estrelles són tots 1)
    const rang = [];
    llista.forEach((r, i) => rang.push(i && r.p === llista[i - 1].p ? rang[i - 1] : i));
    // A les taules del dia, la posicio del Worker és la compartida: dins de
    // l'empat, la teva és l'última amb les teves inicials (els empats van per
    // ordre d'arribada). Amb el Worker d'abans era la fila, i hi cau igual.
    let quina = -1;
    if (destacat && destacat.posicio > 0) {
      quina = destacat.posicio - 1;
      llista.forEach((r, i) => { if (rang[i] === destacat.posicio - 1 && r.n === destacat.n && r.p === destacat.p) quina = i; });
    } else if (destacat) quina = llista.findIndex(r => r.n === destacat.n && r.p === destacat.p);
    const files = llista.map((r, i) => {
      const meu = i === quina;
      return '<tr style="color:' + (meu ? '#ff0' : '#ddd') + '">' +
        '<td style="text-align:right;padding:1px 6px;color:#888">' + (rang[i] + 1) + '</td>' +
        '<td style="padding:1px 6px">' + r.n + '</td>' +
        '<td style="text-align:right;padding:1px 6px">' + escriu(joc, r.p) + '</td></tr>';
    }).join('');
    return '<table style="margin:0 auto;font:13px monospace;border-collapse:collapse">' + files + '</table>';
  }

  // qui mana ara mateix a cada joc, per no haver de preguntar-ho a cada fotograma
  const lideres = {};

  // El marcador ensenya les inicials de qui va primer i la seva puntuacio,
  // com a les maquines. Mentre l'estas superant, hi surt TU amb la teva.
  function marcador(joc, element, punts = 0) {
    if (!element) return;
    const l = lideres[joc];
    const meu = Math.max(punts, local(joc));
    if (l && punts > l.p) element.textContent = 'TU ' + escriu(joc, punts);
    else if (l) element.textContent = l.n + ' ' + escriu(joc, l.p);
    else element.textContent = meu ? 'TU ' + escriu(joc, meu) : '—';
  }

  // plafo per als jocs que no en tenen cap on ensenyar la taula
  function panell(titol, cos) {
    const fons = document.createElement('div');
    fons.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.8);z-index:9998;' +
      'display:flex;align-items:center;justify-content:center;font-family:monospace';
    fons.innerHTML = '<div style="text-align:center;color:#fff;border:1px solid #555;border-radius:10px;' +
      'padding:16px 24px;background:rgba(0,0,0,.95);max-width:80%">' + titol +
      '<div style="margin:10px 0">' + cos + '</div>' +
      peuFinal('o toca per continuar') + '</div>';
    fons.addEventListener('click', () => fons.remove());
    document.body.appendChild(fons);
    return fons;
  }

  // La taula amb la teva entrada marcada. Si aquest mòbil ja l'havia enviat
  // (meva), el servidor no en torna la posició: es mira a la taula.
  function taulaTeva(r, n, punts, joc) {
    let posicio = r.posicio;
    const e = r.meva && (r.top || []).find(x => x.n === n);
    if (e) { punts = e.p; posicio = 1 + r.top.filter(x => x.p > e.p).length; }
    return { html: taulaHTML(r.top, { n, p: punts, posicio }, joc), posicio };
  }
  // El final d'una partida: envia la puntuacio i, si cal, demana les inicials
  async function acaba(joc, punts) {
    const delDia = esDelDia(joc), abans = nom();
    // A les partides del dia, qui no té inicials les ha de posar encara que
    // no faci rècord: si no, no s'enviava res i a la lliga (i al concurs de
    // Nadal) no li comptava ni el punt per haver-hi jugat. Ho va veure
    // l'usuari.
    let jaDemanat = false;
    if (delDia && !abans) {
      jaDemanat = true;
      await demanaNom('LA PARTIDA D\'AVUI', 'Posa les teves inicials perquè et compti a la classificació.<br>Posa sempre les mateixes.');
      guardaPendent(joc, nom(), punts, segonsObert());
      treuPendent(joc, '', punts);
      if (esperen) esperen.n = nom();
    }
    if (!punts) {
      // A les partides del dia, fer 0 tambe es haver-hi jugat, i a la lliga
      // de la setmana aixo val un punt. S'envia, sense demanar res, si ja hi
      // ha inicials: el Worker t'apunta com a jugat pero no et posa a la
      // taula. (A la Gofra, qui no l'acabava no comptava ni com a jugat.)
      if (delDia && nom()) {
        esperen = null;
        const r = await enviaPost(joc, nom(), 0);
        if (!r && perduda()) return { html: avisPendent(), posicio: 0 };
        if (r && r.top) return { html: taulaHTML(r.top, null, joc) + (r.repetida && !r.meva ? avisRepetida() : ''), posicio: 0 };
      }
      return { html: taulaHTML(await crida('/records/' + joc), null, joc), posicio: 0 };
    }

    const actual = await crida('/records/' + joc);
    if (actual === null) {
      if (perduda() && nom()) { guardaPendent(joc, nom(), punts); return { html: avisPendent(), posicio: 0 }; }
      return { html: avisFall(), posicio: 0 };
    }

    // A les partides del dia nomes compta la primera de cada inicials, encara
    // que la facis des d'un altre mobil: el Worker apunta qui ja hi ha jugat.
    // Per aixo s'hi envia sempre, encara que no entris als 10 millors.
    const hiEntra = actual.length < 10 || punts > actual[actual.length - 1].p;
    // la que aquest mobil ja havia enviat sola (en marxar de l'app, o en
    // obrir-la despres): no cal tornar a demanar les inicials
    const ja = delDia && enviades()[joc];
    if (!hiEntra && !ja) {
      if (delDia && nom()) {
        esperen = null;
        const r = await enviaPost(joc, nom(), punts);
        if (!r && perduda()) return { html: taulaHTML(actual, null, joc) + avisPendent(), posicio: 0 };
        if (r && r.repetida) return { html: taulaHTML(actual, null, joc) + avisRepetida(), posicio: 0 };
      }
      return { html: taulaHTML(actual, null, joc), posicio: 0 };
    }

    const n = ja || (jaDemanat ? nom() : await demanaNom());
    esperen = null;
    if (delDia && !jaDemanat && n !== abans) treuPendent(joc, abans, punts);   // les ha canviades: va amb les noves
    const res = await enviaPost(joc, n, punts);
    if (!res) return { html: taulaHTML(actual, null, joc) + (perduda() ? avisPendent() : avisFall()), posicio: 0 };
    if (res.repetida && !res.meva) return { html: taulaHTML(res.top, null, joc) + avisRepetida(), posicio: 0 };
    if (res.top && res.top.length) lideres[joc] = { n: res.top[0].n, p: res.top[0].p };
    return taulaTeva(res, n, punts, joc);
  }

  return {
    novetats: NOVETATS, novetat, get primer() { return primer; }, local, desaLocal, nom, marcador, migra, panell, peuFinal, pantallaInicial, tema,
    get clar() { return temaClar; },

    // Els 10 millors de tots els jocs de cop, per a la pagina principal.
    async tots() {
      return await cridaDesada('/records');
    },

    // La lliga de la setmana i qui guanya avui cada partida del dia.
    // Amb les inicials, també quines d'avui ja has fet (des d'on sigui).
    async lliga() {
      const n = nom();
      return await cridaDesada('/lliga' + (n ? '?nom=' + encodeURIComponent(n) : ''));
    },
    // D'on surten els punts d'unes inicials a la lliga o al concurs (la portada, tocant un nom).
    async detall(nom) {
      return await crida('/lliga/detall?nom=' + encodeURIComponent(nom));
    },
    // El xat de la portada: els últims missatges, i enviar-ne un. Enviar torna
    // el que diu el servidor ({ok, missatges} o {error}), i {error:'xarxa'}
    // si no hi arriba.
    async xat() {
      return await crida('/xat');
    },
    async enviaXat(n, text) {
      const aborta = new AbortController();
      const t = setTimeout(() => aborta.abort(), TEMPS_MAX);
      try {
        const r = await fetch(URL_BASE + '/xat', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nom: n, text }), signal: aborta.signal });
        let d = null; try { d = await r.json(); } catch (e) { }
        return d || { error: r.ok ? '' : 'servidor' };
      } catch (e) { return { error: 'xarxa' }; }
      finally { clearTimeout(t); }
    },

    // Qui va primer. Torna null si no s'hi pot connectar.
    async lider(joc) {
      const llista = await crida('/records/' + joc);
      if (llista === null) return null;
      lideres[joc] = llista.length ? { n: llista[0].n, p: llista[0].p } : null;
      return lideres[joc];
    },

    // Consulta qui mana i ho pinta al marcador. Sense xarxa hi deixa el
    // teu record local, perque el jugador sempre hi vegi alguna cosa.
    async pintaMillor(joc, element, punts = 0) {
      if (!element) return;
      marcador(joc, element, punts);
      await this.lider(joc);
      marcador(joc, element, punts);
    },

    // En acabar la partida: desa el local, envia la puntuacio i, si entra
    // entre els 10 millors, demana les inicials. Torna el HTML de la taula.
    async fiPartida(joc, punts) {
      desaLocal(joc, punts);
      if (!esDelDia(joc)) return await acaba(joc, punts);
      // la del dia s'apunta abans de demanar res: si es tanca l'app ara
      // mateix, s'enviarà sola (vegeu jocs-pendents)
      apunta(joc, punts);
      if (enviades()[joc]) esperen = null;   // ja s'ha enviat sola
      try { return await acaba(joc, punts); }
      finally { enMarxa.delete(joc); if (esperen && esperen.joc === joc) esperen = null; }
    },
    taulaHTML,
    formata: (joc, f) => { formats[joc] = f; },

    // La llista sencera d'una taula, o null si no s'hi pot connectar.
    async llista(joc) {
      return await crida('/records/' + joc);
    },

    // Envia la puntuacio sense demanar res, amb les inicials que ja hi ha.
    // Per als jocs que en un mateix final pugen dues taules (La Gofra: la del
    // dia i la de les estrelles acumulades): dues finestretes seguides per
    // demanar les inicials serien una nosa.
    async envia(joc, punts) {
      const n = nom();
      if (!n || !punts) return null;
      return await enviaPost(joc, n, punts);
    },
    pendents, reintenta, apunta, perAra, mitges,

    // per a les proves i per si algun joc vol saber si el so esta engegat
    so: () => soActiu,
    posaSo,
    canalsSo: () => volums.map(g => g.gain.value),
  };
})();
