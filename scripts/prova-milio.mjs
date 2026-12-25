// Comprova La Màquina del Milió: que la bola no travessi mai cap paret ni
// s'escoli al carril del llançador (un jugador automàtic hi juga moltes
// partides), que tots els trets surtin del carril, que les paletes facin
// saltar la bola i que s'hi pugui aturar a sobre, els bolets, les gomes, les
// dianes (M I L I O), els carrils de dalt i el multiplicador, el forat i la
// bola extra, el bonus en perdre la bola, el funicular que puja a les roses, la
// barretina que salva la bola dels passadissos, el milió amb els focs
// artificials, la vibració, el final de la partida i la taula; i que es jugui
// amb el dit (les dues meitats alhora, els botons, LLANÇA), la pausa, i que hi
// capiga a 320 px.
//
//   node scripts/prova-milio.mjs

import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const ARREL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let malament = 0;
const diu = (be, text) => { if (!be) malament++; console.log(`${be ? '✓' : '✗'} ${text}`); };
const b = await chromium.launch();
const errors = [], enviats = [];
const obre = async ({ w = 390, h = 800 } = {}) => {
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
  await p.goto('file://' + resolve(ARREL, 'milio.html'));
  await p.evaluate(() => { localStorage.setItem('jugador', 'TST'); document.querySelectorAll('body > div[style*="position: fixed"]').forEach(d => { if (d.id !== 'msg') d.remove(); }); paused = false; });
  return { ctx, p };
};

// les eines de dins de la pàgina: fer córrer la física a mà, i el jugador automàtic
const EINES = () => {
  window.sim = (s, cada) => { const n = Math.round(s * 600); for (let i = 0; i < n; i++) { pas(1 / 600); if (cada && cada()) return i / 600; } return null; };
  // com una persona: puja la paleta quan la bola hi arriba; i si la bola s'hi
  // queda quieta a sobre, la deixa anar i torna a picar quan rodola
  // I com una persona, no és perfecte: cada vegada que la bola arriba a una
  // paleta reacciona amb un retard diferent, i una de cada set no hi arriba.
  // Fent-ho sempre igual, trobava una jugada (passar-se-la d'una paleta a
  // l'altra) i la repetia per sempre.
  window.bot = (reaccio = 18, llavor = 1) => {
    const hold = [0, 0], quieta = [0, 0], solta = [0, 0], espera = [0, 0], prop = [false, false];
    let s = llavor * 7919 + 13;const atzar = () => (s = (s * 16807) % 2147483647) / 2147483647;
    return () => {
      for (let i = 0; i < 2; i++) {
        { const pl = PALES[i], d = Math.hypot(bola.x - pl.px, bola.y - pl.py), ara = d < LLARG + R + reaccio + 30;
          if (ara && !prop[i]) espera[i] = atzar() < 1 / 7 ? 9 : atzar() * .06;
          prop[i] = ara; if (espera[i] > 0) { espera[i] -= 1 / 600; if (!hold[i]) { PALES[i].premuda = false; continue; } } }
        const pl = PALES[i], dx = bola.x - pl.px, dy = bola.y - pl.py, d = Math.hypot(dx, dy);
        const costat = i === 0 ? dx > -12 : dx < 12;
        if (solta[i] > 0) { solta[i] -= 1 / 600; pl.premuda = false; continue; }
        if (pl.premuda && Math.hypot(bola.vx, bola.vy) < 80 && d < LLARG + 20) { if ((quieta[i] += 1 / 600) > .5) { quieta[i] = 0; solta[i] = .25; prop[i] = false; pl.premuda = false; continue; } } else quieta[i] = 0;
        if (bola.estat === 'joc' && d > 26 && d < LLARG + R + reaccio && costat && bola.vy > -150 && dy < 25) { pl.premuda = true; hold[i] = .14; }
        else if (hold[i] > 0) hold[i] -= 1 / 600; else pl.premuda = false;
      }
    };
  };
};

// ===== LA BOLA NO S'ESCAPA MAI, I QUANTS PUNTS ES FAN =====
// Vint-i-quatre partides, en tres tandes alhora (cadascuna a la seva pàgina)
const tanda = async de => {
  const { ctx, p } = await obre();
  await p.evaluate(EINES);
  const r = await p.evaluate(de => {
    paused = true;
    // l'atzar de la pàgina (la franja del tret, el sorteig) surt d'una llavor:
    // si no, cada vegada que es passa la prova la mitjana és una altra
    let sr = 4242 + de; Math.random = () => (sr = (sr * 16807) % 2147483647) / 2147483647;
    // quant entra la bola dins d'una paret (després de resoldre els xocs)
    const dins = () => {
      let pitjor = 0;
      for (const s of segs) {
        if (s.tipus === 'diana' && !s.actiu) continue;
        if (s.tipus === 'porta' || s.tipus === 'barrera' && J.vago.mode === 'baix') continue;
        const dx = s.bx - s.ax, dy = s.by - s.ay, l2 = dx * dx + dy * dy;
        let t = ((bola.x - s.ax) * dx + (bola.y - s.ay) * dy) / l2; t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(bola.x - s.ax - dx * t, bola.y - s.ay - dy * t);
        pitjor = Math.max(pitjor, R + s.r - d);
      }
      for (const c of cercles) pitjor = Math.max(pitjor, R + c.r - Math.hypot(bola.x - c.x, bola.y - c.y));
      return pitjor;
    };
    const res = { partides: 0, punts: [], durada: [], pitjor: 0, fora: 0, carril: 0, milions: 0, encallada: 0, perMinut: [], cops: { diana: 0, forat: 0, funicular: 0, barret: 0, boles: 0 } };
    for (let g = de; g < de + 8; g++) {
      nova(); const jug = bot(10 + (g % 4) * 6, g + 1);
      let costat = null, aturadesAbans = 0, estatAnt = 'carril';
      const forces = [.2, .45, .7, .95];
      let tir = 0, ultimCanvi = 0, puntsAnt = 0, bolaAnt = 1;
      sim(300, () => {
        // que la bola no es quedi mai 20 segons seguits sense fer cap punt ni perdre's
        if (J.punts !== puntsAnt || J.bola !== bolaAnt || bola.estat !== 'joc') { ultimCanvi = J.t; puntsAnt = J.punts; bolaAnt = J.bola; }
        else if (J.t - ultimCanvi > 20) { res.encallada++; ultimCanvi = J.t; }
        if (bola.estat === 'carril') { carrega = forces[(g + tir++) % 4]; llanca(); res.cops.boles++; }
        jug();
        if (bola.estat === 'joc') {
          res.pitjor = Math.max(res.pitjor, dins());
          if (bola.x < 20 || bola.x > 388 || bola.y < 30) res.fora++;
          // que no travessi mai la paret del carril
          if (bola.y > 262 && bola.y < 696) { const c = bola.x > 356; if (costat !== null && c !== costat) res.carril++; costat = c; } else costat = null;
        } else costat = null;
        if (bola.estat === 'forat' && estatAnt !== 'forat') res.cops.forat++;
        estatAnt = bola.estat;
        return J.fi;
      });
      res.partides++; res.punts.push(J.punts); res.durada.push(Math.round(J.t)); if (J.milions) res.milions++; res.perMinut.push(J.punts / J.t * 60);
      res.cops.diana += J.bancs; res.cops.funicular += J.viatges; res.cops.barret += J.salvades;
    }
    return res;
  }, de);
  await ctx.close();
  return r;
};
{
  const r = (await Promise.all([0, 8, 16].map(tanda))).reduce((a, x) => {
    for (const k of ['partides', 'fora', 'carril', 'milions', 'encallada']) a[k] += x[k];
    for (const k of ['punts', 'durada', 'perMinut']) a[k].push(...x[k]);
    for (const k in a.cops) a.cops[k] += x.cops[k];
    a.pitjor = Math.max(a.pitjor, x.pitjor); return a;
  });
  const ord = r.punts.slice().sort((a, b) => a - b), mitjana = Math.round(r.punts.reduce((a, b) => a + b, 0) / r.punts.length);
  const durMitjana = Math.round(r.durada.reduce((a, b) => a + b, 0) / r.durada.length);
  diu(r.pitjor < 1.5 && r.fora === 0 && r.carril === 0,
    `en ${r.partides} partides del jugador automàtic la bola no travessa mai cap paret (com a molt hi entra ${r.pitjor.toFixed(2)} px), no surt de la taula ni s'escola al carril del llançador`);
  // El jugador automàtic no apunta: pica quan la bola arriba a la paleta. Ha
  // de fer prou punts perquè valgui la pena, i el milió ha de sortir de tant
  // en tant, però no cada partida: és per a qui apunta.
  diu(r.encallada === 0, `la bola no es queda mai 20 segons seguits sense fer cap punt (${r.encallada} vegades)`);
  const acabades = r.durada.filter(d => d < 300).length;
  diu(acabades >= r.partides * .75, `${acabades} de ${r.partides} partides s'acaben soles abans dels 5 minuts (${durMitjana} s de mitjana)`);
  // Amb el funicular i la barretina la bola dura el doble, i es fan més punts
  // que abans (eren 772.000 de mitjana i el milió en 4 de 24).
  diu(mitjana > 500000 && mitjana < 1400000 && r.milions >= 4 && r.milions <= 14,
    `sense apuntar, ${mitjana.toLocaleString('ca')} punts de mitjana; el milió, en ${r.milions} partides de ${r.partides}`);
  console.log(`   la millor ${ord[ord.length - 1].toLocaleString('ca')}, la pitjor ${ord[0].toLocaleString('ca')}; en ${r.cops.boles} boles: MILIO fet ${r.cops.diana} vegades, forat ${r.cops.forat}, funicular ${r.cops.funicular}, barretina ${r.cops.barret}`);
  diu(r.cops.funicular > r.cops.boles * .2 && r.cops.funicular < r.cops.boles * 1.5 && r.cops.barret > r.cops.boles * .4, 'el funicular i la barretina surten sovint, també sense apuntar');
}

// ===== LES PECES, UNA PER UNA =====
{
  const { ctx, p } = await obre();
  await p.evaluate(EINES);
  const r = await p.evaluate(() => {
    paused = true; const o = {};
    // tots els trets surten del carril, del més fluix al més fort
    o.trets = [0, .1, .3, .5, .7, .9, 1].map(c => { nova(); carrega = c; llanca(); let surt = false; sim(2.5, () => { if (bola.x < 340) surt = true; return surt; }); return surt; });
    // cap tret no es perd de seguida pels passadissos dels costats: amb la guia
    // de dalt a l'esquerra massa inclinada, els trets forts feien la volta, tocaven
    // el bolet i queien directes al passadís de l'esquerra (ho va veure l'usuari)
    o.perdutsTret = [];
    for (let k = 0; k <= 70; k++) {
      const c = .3 + k * .01; nova(); carrega = c; llanca(); let sortit = false;
      sim(4, () => { if (bola.x < 350) sortit = true;
        if (sortit && bola.estat === 'joc' && bola.y > 560) { if (bola.x < 52 || (bola.x > 324 && bola.x < 356)) o.perdutsTret.push(Math.round(c * 100)); return true; } });
    }
    // la bola s'atura a sobre de la paleta aixecada, i una paletada la fa sortir disparada
    nova(); bola.estat = 'joc'; bola.x = 150; bola.y = 560; PALES[0].premuda = true; sim(1.2);
    o.bressol = { v: Math.hypot(bola.vx, bola.vy), y: bola.y, estat: bola.estat };
    nova(); bola.estat = 'joc'; bola.x = 158; bola.y = 600; sim(.4); PALES[0].premuda = true; let vmax = 0, vy = 0;
    sim(.08, () => { const v = Math.hypot(bola.vx, bola.vy); if (v > vmax) { vmax = v; vy = bola.vy; } });
    o.cop = { vmax, vy }; o.PT = Object.assign({}, PT);
    // la bola no travessa la paleta caient de molt amunt i molt de pressa
    nova(); bola.estat = 'joc'; bola.x = 160; bola.y = 500; bola.vy = 2300; PALES[0].premuda = true; let sota = false;
    sim(.4, () => { if (bola.y > 680 && bola.x > 130 && bola.x < 175) sota = true; });
    o.noTravessa = !sota;
    // un bolet
    nova(); bola.estat = 'joc'; bola.x = 140; bola.y = 180; bola.vx = 0; bola.vy = 200; let vSurt = 0;
    sim(.3, () => { if (BOLETS[0].llum === J.t) vSurt = Math.hypot(bola.vx, bola.vy); });
    o.bolet = { punts: J.punts, v: vSurt };
    // una goma
    nova(); bola.estat = 'joc'; bola.x = 130; bola.y = 520; bola.vx = -500; bola.vy = 300; sim(.2);
    o.goma = { punts: J.punts, vx: bola.vx };
    // les dianes: una per una, i les cinc fan MILIO
    nova(); J.mult = 2;
    const tomba = i => { bola.estat = 'joc'; bola.x = 300; bola.y = 349 + i * 22; bola.vx = 700; bola.vy = 0; sim(.08); };
    for (let i = 0; i < 4; i++) tomba(i);
    o.quatre = { dretes: DIANES.filter(d => d.actiu).length, punts: J.punts };
    tomba(4);
    o.cinc = { dretes: DIANES.filter(d => d.actiu).length, punts: J.punts, bancs: J.bancs, rotul: J.rotul && J.rotul.t };
    bola.estat = 'carril'; sim(1.2); o.aixecades = DIANES.filter(d => d.actiu).length;
    // la segona vegada encén la bola extra, i el forat la dona
    for (let i = 0; i < 5; i++) tomba(i);
    o.extraEncesa = J.extraEncesa;
    { const abans = [J.bancs, J.encesos, J.extraEncesa]; o.dianesExtra = []; J.bancs = 0; J.encesos = 0; for (let k = 1; k <= 13; k++) { J.extraEncesa = false; bola.estat = 'carril'; sim(1.2); for (let i = 0; i < 5; i++) tomba(i); if (J.extraEncesa) o.dianesExtra.push(k); } [J.bancs, J.encesos, J.extraEncesa] = abans; J.extres = 0; J.mult = 2; J.punts = 0; J.milions = 0; J.regals = 0; }
    bola.estat = 'joc'; bola.x = FORAT.x + 5; bola.y = FORAT.y - 30; bola.vx = 0; bola.vy = 100; const punts0 = J.punts;
    sim(.4); o.forat = { estat: bola.estat, extres: J.extres, extraEncesa: J.extraEncesa, punts: J.punts - punts0 };
    sim(1.2); o.foratSurt = { estat: bola.estat, vx: bola.vx };
    // els tres carrils de dalt pugen el multiplicador
    nova();
    for (const x of CARRILS) { bola.estat = 'joc'; bola.x = x; bola.y = 70; bola.vx = 0; bola.vy = 300; sim(.1); }
    o.carrils = { mult: J.mult, bonus: J.bonus, punts: J.punts };
    // perdre la bola: el bonus, i la següent
    bola.estat = 'joc'; bola.x = 188; bola.y = 700; bola.vx = 0; bola.vy = 500; const p0 = J.punts, b0 = J.bonus;
    sim(.1); o.perduda = bola.estat; sim(2.5);
    o.bonus = { guanyat: J.punts - p0, esperat: b0 * PT.bonus * 2, bola: J.bola, estat: bola.estat, mult: J.mult, bonusAra: J.bonus };
    // el milió: bola extra, i la perduda es torna a tirar
    nova(); J.bola = 3; punts(999000); punts(2000);
    o.milio = { extres: J.extres, milions: J.milions, rotul: J.rotul && J.rotul.t };
    bola.estat = 'joc'; bola.x = 188; bola.y = 700; bola.vy = 500; sim(2.5);
    o.tornaTirar = { bola: J.bola, fi: J.fi, extres: J.extres, estat: bola.estat };
    return o;
  });
  diu(r.trets.every(x => x), 'tots els trets surten del carril, del més fluix al més fort');
  diu(r.perdutsTret.length <= 2, `de 71 trets, del 30% al 100% de la molla, ${r.perdutsTret.length} es perden de seguida per un passadís dels costats${r.perdutsTret.length ? ' (' + r.perdutsTret.join('%, ') + '%)' : ''}`);
  diu(r.bressol.v < 5 && r.bressol.estat === 'joc', `la bola s'atura a sobre de la paleta aixecada (${r.bressol.v.toFixed(1)} px/s)`);
  diu(r.cop.vmax > 1500 && r.cop.vy < -1000, `una paletada la fa sortir disparada amunt (${Math.round(r.cop.vmax)} px/s)`);
  diu(r.noTravessa, 'la bola no travessa la paleta encara que hi caigui a tota velocitat');
  // els punts de cada cosa es llegeixen del joc (PT), que es poden tornar a calibrar
  const PT = r.PT, cat = n => n.toLocaleString('ca');
  diu(r.bolet.punts >= PT.bolet && r.bolet.v >= 700, `el bolet fa saltar la bola (${Math.round(r.bolet.v)} px/s) i dona ${cat(PT.bolet)} (en rebotar, ${r.bolet.punts} en total)`);
  diu(r.goma.punts === PT.goma && r.goma.vx > 300, `la goma de sobre la paleta la fa rebotar (${Math.round(r.goma.vx)} px/s) i dona ${cat(PT.goma)}`);
  diu(r.quatre.dretes === 1 && r.quatre.punts === 4 * PT.diana, `cada diana es tomba i dona ${cat(PT.diana)}`);
  diu(r.cinc.dretes === 0 && r.cinc.bancs === 1 && r.cinc.punts === 5 * PT.diana + 2 * PT.milio && r.cinc.rotul === 'MILIO!', `les cinc fan MILIO: ${cat(PT.milio)} pel multiplicador (×2: ${cat(2 * PT.milio)})`);
  diu(r.aixecades === 5, 'al cap d\'un segon les dianes tornen a estar dretes');
  diu(r.extraEncesa && r.dianesExtra.join() === '2,6,12', `la segona vegada encén la bola extra al forat, i després cada vegada més separades (${r.dianesExtra.join(', ')})`);
  diu(r.forat.estat === 'forat' && r.forat.extres === 1 && !r.forat.extraEncesa && r.forat.punts === 2 * PT.forat, `el forat xucla la bola, dona ${cat(PT.forat)} pel multiplicador i la bola extra`);
  diu(r.foratSurt.estat === 'joc' && r.foratSurt.vx > 0, 'i al cap d\'un moment la torna a treure cap al mig');
  diu(r.carrils.mult === 2 && r.carrils.bonus === 3, `els tres carrils de dalt pugen el multiplicador del bonus (×${r.carrils.mult})`);
  diu(r.perduda === 'perduda' && r.bonus.guanyat === r.bonus.esperat && r.bonus.bola === 2 && r.bonus.estat === 'carril' && r.bonus.mult === 1 && r.bonus.bonusAra === 0,
    `perdent la bola es compta el bonus (${r.bonus.guanyat}) i surt la segona, amb el multiplicador a 1`);
  diu(r.milio.extres === 1 && r.milio.milions === 1 && r.milio.rotul === 'EL MILIÓ!', 'el primer milió dona una bola extra');
  diu(!r.tornaTirar.fi && r.tornaTirar.bola === 3 && r.tornaTirar.extres === 0 && r.tornaTirar.estat === 'carril', 'i perdent la tercera, es torna a tirar en lloc d\'acabar');
  await ctx.close();
}

// ===== SACSEJAR I TILT, EL TRET D'HABILITAT I EL SORTEIG =====
{
  const { ctx, p } = await obre();
  await p.evaluate(EINES);
  const r = await p.evaluate(() => {
    paused = true; const o = {};
    // una sacsejada: la bola cau cap a baix i se'n va cap amunt i cap al mig
    nova(); llanca(); bola.estat = 'joc'; bola.x = 60; bola.y = 560; bola.vx = 0; bola.vy = 500;
    sacseja(); o.una = { vy: bola.vy, vx: bola.vx, tilt: J.tilt };
    // dues seguides: avisa, i la tercera fa TILT
    sacseja(); o.avis = J.rotul && J.rotul.t; sacseja(); o.tilt = J.tilt;
    // amb TILT les paletes no pugen i no es compta res
    const p0 = J.punts; punts(5000); PALES[0].premuda = false; tecla[0] = true; actualitzaPales();
    o.mortes = { punts: J.punts - p0, pala: PALES[0].premuda }; tecla[0] = false; actualitzaPales();
    // i en perdre la bola no hi ha bonus, i la següent ja va bé
    J.bonus = 4; bola.x = 188; bola.y = 700; bola.vx = 0; bola.vy = 600; const p1 = J.punts;
    sim(2.5); o.despres = { bonus: J.punts - p1, tilt: J.tilt, estat: bola.estat, bola: J.bola, franja: !!J.franja };
    // espaiades, mai no fan TILT
    nova(); llanca(); bola.estat = 'joc'; bola.x = 188; bola.y = 300; let tilt = false;
    for (let k = 0; k < 6; k++) { bola.x = 188; bola.y = 300; bola.vx = 0; bola.vy = 0; sacseja(); tilt ||= J.tilt; for (let i = 0; i < 2.2 * 600; i++) { pas(1 / 600); if (bola.y > 500) { bola.y = 300; bola.vy = 0 } } }
    o.espaiades = !tilt;
    // el tret d'habilitat: dins la franja, premi; fora, res; i només el primer
    nova(); const f = J.franja; carrega = (f.a + f.b) / 2; const q0 = J.punts; llanca(); o.dins = { punts: J.punts - q0, franja: J.franja, rotul: J.rotul && J.rotul.t, a: f.a, b: f.b };
    nova(); const g = J.franja; carrega = g.a > .5 ? .2 : .97; const q1 = J.punts; llanca(); o.fora = J.punts - q1;
    // el sorteig: si surt la xifra dels milers dels punts, una bola més
    const prova = (guanya) => {
      nova(); J.punts = 123000; J.bola = 3; J.extres = 0; J.bonus = 0;
      const ran = Math.random; Math.random = () => guanya ? .35 : .05;   // .35 → 3, com els milers de 123.000
      bola.estat = 'joc'; bola.x = 188; bola.y = 700; bola.vx = 0; bola.vy = 600;
      sim(2.2); const enSorteig = { s: !!J.sorteig, fi: J.fi };
      sim(5.5); Math.random = ran;
      return { enSorteig, fi: J.fi, bola: J.bola, estat: bola.estat, fet: J.sorteigFet };
    };
    o.perd = prova(false); o.guanya = prova(true);
    // i un cop guanyat, la partida s'acaba en perdre aquella bola, sense un altre sorteig
    bola.estat = 'joc'; bola.x = 188; bola.y = 700; bola.vx = 0; bola.vy = 600; sim(3); o.desprésGuanyar = { fi: J.fi, sorteig: !!J.sorteig };
    o.PT = PT;
    return o;
  });
  diu(r.una.vy < 0 && r.una.vx > 0 && !r.una.tilt, `sacsejant, la bola que queia se'n va cap amunt i cap al mig (${Math.round(r.una.vx)}, ${Math.round(r.una.vy)} px/s)`);
  diu(r.avis === 'COMPTE!' && r.tilt, 'dues sacsejades seguides avisen (COMPTE!) i la tercera fa TILT');
  diu(r.mortes.punts === 0 && !r.mortes.pala, 'amb TILT les paletes no pugen i no es compta cap punt');
  diu(r.despres.bonus === 0 && !r.despres.tilt && r.despres.estat === 'carril' && r.despres.bola === 2 && r.despres.franja, 'i la bola es perd sense bonus; la següent ja va normal');
  diu(r.espaiades, 'sacsejant de tant en tant (cada dos segons) no fa mai TILT');
  diu(r.dins.punts === r.PT.tret && r.dins.franja === null && r.dins.rotul === "TRET D'HABILITAT!", `deixant anar LLANÇA a la franja verda (${Math.round(r.dins.a * 100)}%-${Math.round(r.dins.b * 100)}%) es guanya el tret d'habilitat (${r.PT.tret.toLocaleString('ca')})`);
  diu(r.fora === 0, 'i fora de la franja, res');
  diu(r.perd.enSorteig.s && !r.perd.enSorteig.fi && r.perd.fi, 'en perdre l\'última bola surt el sorteig i, si no coincideix, s\'acaba la partida');
  diu(r.guanya.enSorteig.s && !r.guanya.fi && r.guanya.bola === 3 && r.guanya.estat === 'carril', 'si coincideix, una bola més');
  diu(r.desprésGuanyar.fi && !r.desprésGuanyar.sorteig, 'i perdent aquella, s\'acaba sense un altre sorteig');
  await ctx.close();
}

// ===== EL FUNICULAR =====
{
  const { ctx, p } = await obre();
  await p.evaluate(EINES);
  const r = await p.evaluate(() => {
    paused = true; const o = { PT: Object.assign({}, PT) };
    let sr = 99; Math.random = () => (sr = (sr * 16807) % 2147483647) / 2147483647;
    const X = ESTACIO.x, Y = ESTACIO.y, posa = (x, y, vx, vy) => { bola.estat = 'joc'; bola.x = x; bola.y = y; bola.vx = vx; bola.vy = vy; };
    const entra = () => { posa(X - 4, Y + 45, 12, -800); return sim(.3, () => bola.estat === 'funicular') !== null; };
    // hi entra per sota, puja al vagó, el vagó se l'emporta amunt i la deixa caure
    nova(); J.franja = null; const p0 = J.punts; entra();
    o.entra = { estat: bola.estat, punts: J.punts - p0, rotul: J.rotul && J.rotul.t }; dibuixa(); o.boto = document.getElementById('b-llanca').textContent;
    let lluny = 0, salt = 0, ax = bola.x, ay = bola.y; const t0 = J.t;
    sim(4, () => { if (bola.estat === 'joc') return true; salt = Math.max(salt, Math.hypot(bola.x - ax, bola.y - ay)); ax = bola.x; ay = bola.y; if (J.vago.mode === 'puja') { const q = viaA(J.vago.d); lluny = Math.max(lluny, Math.hypot(bola.x - q.x, bola.y - q.y)); } });
    o.viatge = { lluny, salt, s: J.t - t0, x: bola.x, y: bola.y, rosa: CARRILS.findIndex(x => Math.abs(x - bola.x) < 3) }; sim(.45); o.rosa = J.carrils.join('');
    // l'horari: el vagó es queda una estona a dalt; mentrestant la barrera és abaixada i la bola hi rebota
    posa(X + 3, Y + 45, 0, -900); let dalt = 999; sim(.25, () => { dalt = Math.min(dalt, bola.y); }); o.barrera = { estat: bola.estat, vy: bola.vy, dalt: dalt - Y };
    bola.estat = 'forat'; bola.surt = 1e9; sim(20, () => J.vago.mode === 'baix'); o.horari = J.t - t0; o.torna = J.vago.d; o.obre = entra();
    // amb una bola nova, torna de seguida
    sim(4, () => bola.estat === 'joc'); posa(188, 700, 0, 600); sim(6, () => bola.estat === 'carril'); const t1 = J.t; sim(3, () => J.vago.mode === 'baix'); o.bolaNova = J.t - t1;
    // sigui quina sigui la rosa que falta, hi va; i quan és l'última, el bonus puja
    o.roses = [];
    for (let m = 0; m < 7; m++) { nova(); J.carrils = [m & 1, (m >> 1) & 1, (m >> 2) & 1]; const abans = J.carrils.slice(); entra(); sim(4, () => bola.estat === 'joc'); const encesa = []; sim(.35, () => { J.carrils.forEach((x, i) => { if (x && !abans[i] && !encesa.includes(i)) encesa.push(i); }); }); o.roses.push({ m, n: encesa.length, mult: J.mult, falta: abans.filter(x => !x).length }); }
    // la via va enlairada: la bola hi passa per sota sense tocar res
    nova(); posa(302, 100, 0, 100); sim(.22); o.sota = { x: bola.x, vx: bola.vx };
    // només s'hi entra per sota: la que hi cau de dalt o hi va de costat rebota
    o.costat = { n: 0, entren: 0, quietes: 0 };
    for (let x = X - 46; x <= X + 46; x += 4) for (const vx of [0, 60, -60]) { nova(); posa(x, Y - 70, vx, 0); o.costat.n++; if (sim(6, () => bola.estat !== 'joc' || bola.y > Y + 24) === null) o.costat.quietes++; if (bola.estat === 'funicular') o.costat.entren++; }
    for (const k of [-1, 1]) for (let y = Y - 16; y <= Y + 4; y += 2) for (const v of [200, 500, 900]) { nova(); posa(X + k * 42, y, -k * v, 0); o.costat.n++; sim(.12, () => bola.estat !== 'joc'); if (bola.estat === 'funicular') o.costat.entren++; }
    // tirant amb la paleta esquerra: quants mil·lisegons hi ha per encertar-la, segons d'on ve la bola
    o.marge = {};
    const arriba = { 'de la dreta': [250, 560, -220, 60], 'de dalt': [150, 420, 0, 100], 'del passadís': [66, 530, 0, 250] };
    for (const com in arriba) { let hi = 0; for (let ms = 250; ms <= 720; ms += 3) { nova(); J.franja = null; J.barret = false; posa(...arriba[com]); sim(ms / 1000); if (bola.y > 690 || bola.estat !== 'joc') break; if (Math.hypot(bola.x - PALES[0].px, bola.y - PALES[0].py) > LLARG + R + 14) continue; PALES[0].premuda = true; sim(.9, () => bola.estat !== 'joc'); if (bola.estat === 'funicular') hi += 3; } o.marge[com] = hi; }
    // cada bola, com a molt, un viatge cada deu segons: no hi ha cap bucle
    let tornen = 0; for (let k = 0; k < 60; k++) { nova(); J.barret = false; J.carrils = [0, 1, 2].map(i => i === k % 3 ? 0 : 1); entra(); sim(4, () => bola.estat === 'joc'); sim(9, () => bola.estat !== 'joc' || bola.y > 600); if (bola.estat === 'funicular') tornen++; }
    o.tornen = tornen;
    // el bonus té un màxim
    nova(); J.bonus = 14; bonusMes(3); o.bonusMax = J.bonus;
    return o;
  });
  diu(r.entra.estat === 'funicular' && r.entra.punts === r.PT.funicular && r.entra.rotul === 'EL FUNICULAR' && r.boto === 'SACSEJA', `la bola que entra a l'estació del funicular fa ${r.PT.funicular.toLocaleString('ca')} punts`);
  diu(r.viatge.lluny < .5 && r.viatge.salt < 4 && r.viatge.s < 2.2 && r.viatge.y < 80 && r.viatge.rosa === 2 && r.rosa === '001', `el vagó la puja per la via, sense cap saltiró, i la deixa caure a sobre d'una rosa (${r.viatge.s.toFixed(1)} s), que s'encén`);
  diu(r.barrera.estat === 'joc' && r.barrera.vy > 0 && r.barrera.dalt > 10, 'mentre el vagó és a dalt, la barrera és abaixada i la bola hi rebota');
  diu(r.torna === 0 && r.obre && r.horari > 7 && r.horari < 14, `al cap de ${r.horari.toFixed(0)} segons el vagó torna a ser a baix i s'hi pot tornar a entrar`);
  diu(r.bolaNova < 1.5, `amb una bola nova, torna de seguida (${r.bolaNova.toFixed(1)} s)`);
  diu(r.roses.every(x => x.n === 1 && x.mult === (x.falta === 1 ? 2 : 1)), 'sempre va a una rosa apagada, i amb la tercera el multiplicador puja');
  diu(Math.abs(r.sota.x - 302) < .01, 'per sota de la via la bola hi passa sense tocar res');
  diu(r.costat.entren === 0 && r.costat.quietes === 0, `només s'hi entra per sota: de ${r.costat.n} boles que hi cauen de dalt o hi van de costat, ${r.costat.entren} hi entren i ${r.costat.quietes} s'hi queden`);
  diu(r.marge['de la dreta'] >= 60 && r.marge['de dalt'] >= 30 && r.marge['del passadís'] >= 9, `amb la paleta esquerra s'hi pot apuntar (el marge, segons d'on ve la bola: ${Object.entries(r.marge).map(([k, v]) => k + ' ' + v + ' ms').join(', ')})`);
  diu(r.tornen <= 9, `i no fa cap bucle: de 60 viatges, ${r.tornen} hi tornen sense passar per les paletes`);
  diu(r.bonusMax === 15, 'el bonus s\'atura a 15');
  await ctx.close();
}

// ===== LA BARRETINA =====
{
  const { ctx, p } = await obre();
  await p.evaluate(EINES);
  const r = await p.evaluate(() => {
    paused = true; const o = {};
    let sr = 7; const rnd = Math.random = () => (sr = (sr * 16807) % 2147483647) / 2147483647;
    const cau = k => { bola.estat = 'joc'; bola.x = (k ? 341 : 35) + (rnd() - .5) * 8; bola.y = 545; bola.vx = (rnd() - .5) * 80; bola.vy = 100 + rnd() * 700; };
    // salvada: torna a la zona de les paletes, per la dreta i per l'esquerra
    o.costats = [0, 1].map(k => { const c = { agafa: 0, torna: 0, n: 60 }; for (let i = 0; i < c.n; i++) { nova(); J.franja = null; cau(k); if (sim(.6, () => bola.estat === 'barret') === null) continue; c.agafa++; sim(.7, () => bola.estat === 'joc'); if (sim(3, () => bola.y > 570 && bola.x > 66 && bola.x < 310) !== null) c.torna++; } return c; });
    // la segona vegada amb la mateixa bola, es perd; i amb la següent, la barretina hi torna a ser
    nova(); J.franja = null; cau(0); sim(.6, () => bola.estat === 'barret'); o.rotul = J.rotul && J.rotul.t; o.gastada = J.barret; sim(.6); cau(1); sim(1.2); o.segona = { estat: bola.estat, salvades: J.salvades };
    sim(2.5); o.bolaNova = { bola: J.bola, barret: J.barret, estat: bola.estat };
    // la que es perd pel mig no la salva, i amb TILT tampoc cap
    nova(); bola.estat = 'joc'; bola.x = 188; bola.y = 600; bola.vx = 0; bola.vy = 500; sim(1); o.mig = { estat: bola.estat, salvades: J.salvades };
    nova(); J.tilt = true; cau(0); sim(1); o.tilt = { estat: bola.estat, salvades: J.salvades };
    return o;
  });
  const [e, d] = r.costats;
  diu(e.agafa === e.n && d.agafa === d.n && r.rotul === 'SALVADA!', `la barretina agafa la bola que s'escapa per un passadís (${e.agafa + d.agafa} de ${e.n + d.n})`);
  diu(e.torna >= e.n * .9 && d.torna >= d.n * .9, `i la torna a les paletes: ${e.torna} de ${e.n} per l'esquerra i ${d.torna} de ${d.n} per la dreta`);
  diu(!r.gastada && r.segona.estat === 'perduda' && r.segona.salvades === 1, 'una sola vegada per bola: la segona, es perd');
  diu(r.bolaNova.bola === 2 && r.bolaNova.barret && r.bolaNova.estat === 'carril', 'amb la bola següent hi torna a ser');
  diu(r.mig.estat === 'perduda' && r.mig.salvades === 0 && r.tilt.estat === 'perduda' && r.tilt.salvades === 0, 'la que es perd pel mig no la salva, i amb TILT tampoc');
  await ctx.close();
}

// ===== EL MILIÓ: ELS FOCS, LES BOLES EXTRA I LA VIBRACIÓ =====
{
  const { ctx, p } = await obre();
  await p.evaluate(EINES);
  const r = await p.evaluate(() => {
    paused = true; const o = { milions: [] };
    nova(); J.franja = null; bola.estat = 'forat'; bola.surt = 1e9; let abans = 0;
    for (let m = 1; m <= 21; m++) { const f0 = J.focs.length; J.punts = m * 1e6 - 500; punts(1000); if (J.extres > abans) o.milions.push(m); if (m === 2) o.segon = { t: J.rotul.t, t2: J.rotul.t2 }; if (J.focs.length - f0 < 5) o.senseFocs = m; abans = J.extres; }
    // d'una tacada (un bonus molt gros): les que toquin
    nova(); punts(5500000); o.tacada = J.extres;
    // els focs: tots a dins de la taula, i s'acaben
    nova(); J.franja = null; bola.estat = 'forat'; bola.surt = 1e9; J.punts = 999500; punts(1000); o.n = J.focs.length;
    o.fora = J.focs.filter(f => { for (let g = 0; g < 24; g++) { const x = f.x + Math.cos(g / 24 * 6.2832) * f.r, y = f.y + Math.sin(g / 24 * 6.2832) * f.r; if (x < 21 || x > 387 || (y < 170 && ((x - 204) / 184) ** 2 + ((y - 170) / 130) ** 2 > 1)) return true; } return false; }).length;
    paused = false; let t = performance.now(), k = 0; for (; J.focs.length && k < 200; k++) { sim(.04); dibuixa(); } o.dura = k * .04; o.ms = (performance.now() - t) / k; paused = true;
    return o;
  });
  diu(r.milions.join() === '1,5,10,20' && !r.senseFocs, `cada milió fa focs artificials, i dona bola extra als milions ${r.milions.join(', ')} (cada vegada més separades)`);
  diu(r.segon.t === '2 MILIONS!' && r.segon.t2 === 'BOLA EXTRA ALS 5 MILIONS' && r.tacada === 2, 'el rètol diu quan ve la pròxima; i d\'una tacada, les que toquin');
  diu(r.n >= 6 && r.fora === 0 && r.dura > 3 && r.dura < 7, `els focs (${r.n}) esclaten a dins de la taula i duren ${r.dura.toFixed(1)} s`);
  // la vibració: amb els cops, menys amb el so apagat; i sense el navegador que en sàpiga, res
  await p.evaluate(() => { paused = false; nova(); }); await p.click('#b-esq'); await p.evaluate(() => { so.campana(0); }); await p.waitForSelector('#rec-so', { timeout: 3000 }).catch(() => { }); await p.evaluate(() => { paused = true; });
  const v = await p.evaluate(async () => {
    const crides = []; Object.defineProperty(navigator, 'vibrate', { value: x => { crides.push(x); return true; }, configurable: true, writable: true });
    Object.defineProperty(navigator, 'userActivation', { value: { hasBeenActive: true }, configurable: true });
    const bolet = () => { vibraFins = 0; nova(); bola.estat = 'joc'; bola.x = 140; bola.y = 190; bola.vx = 0; bola.vy = 300; const n = crides.length; sim(.12); return crides.length - n; };
    const o = { amb: bolet() };
    vibraFins = 0; crides.length = 0; vibra([60, 50, 60]); vibra(10); o.llarga = crides.length;
    const b = document.getElementById('rec-so'); o.boto = !!b; if (b) b.click(); o.mut = bolet(); if (b) b.click(); o.tornat = bolet();
    navigator.vibrate = undefined; try { bolet(); o.sense = true; } catch (e) { o.sense = String(e); }
    return o;
  });
  diu(v.amb >= 1 && v.llarga === 1, 'els cops fan vibrar el mòbil, i un copet no talla una vibració llarga');
  diu(v.boto && v.mut === 0 && v.tornat >= 1 && v.sense === true, 'amb el so apagat no vibra, i als mòbils que no en saben no passa res');
  // la partida s'acaba amb els focs a mig fer: segueixen fins al final
  await p.evaluate(() => { nova(); J.focs = []; tiraFocs(1); J.focs[0].t = J.t; J.fi = true; bola.estat = 'fi'; paused = false; });
  await p.waitForTimeout(3200);
  diu(await p.evaluate(() => J.fi && J.focs.length === 0), 'si la partida s\'acaba amb focs volant, s\'acaben de cremar');
  await ctx.close();
}

// ===== EL MOLINET =====
{
  const { ctx, p } = await obre();
  await p.evaluate(EINES);
  const r = await p.evaluate(() => {
    paused = true; const o = {};
    let clics = 0; const clic = so.clic; so.clic = () => { clics++; clic(); };
    // la bola el creua de baix a dalt a la velocitat que diem, i després la
    // deixem quieta al carril perquè el molinet giri fins que s'aturi
    const passa = (x, vy, abans) => {
      if (!abans) { nova(); llanca(); }
      bola.estat = 'joc'; bola.x = x; bola.y = MOLI.y + 12; bola.vx = 40; bola.vy = -vy;
      let t = 0; while (bola.y > MOLI.y - 12 && t < 1) { pas(1 / 600); t += 1 / 600; }
      const toca = { vx: bola.vx, vy: bola.vy };
      bola.estat = 'carril'; bola.x = CARRIL_X; bola.y = CARRIL_Y; bola.vx = bola.vy = 0;
      return toca;
    };
    const gira = () => { clics = 0; const p0 = J.punts, v0 = J.voltes; sim(6); return { voltes: J.voltes - v0, punts: J.punts - p0, clics, quiet: J.moli.om === 0 }; };
    o.toca = passa(44, 900); o.rapid = gira();
    o.sense = passa(120, 900); gira();   // la mateixa bola, lluny del molinet
    passa(44, 350); o.lent = gira();
    passa(120, 900); o.alCostat = gira();
    // dues vegades seguides gira més que una
    passa(44, 600); passa(44, 600, true); o.dues = gira();
    passa(44, 600); o.una = gira();
    // amb TILT gira però no dona punts
    passa(44, 900); J.tilt = true; o.tilt = gira();
    o.PT = PT.molinet;
    return o;
  });
  diu(Math.abs(r.toca.vx - r.sense.vx) < 1e-9 && Math.abs(r.toca.vy - r.sense.vy) < 1e-9, 'el molinet no frena ni desvia la bola: hi passa per sota');
  diu(r.rapid.voltes >= 5 && r.rapid.voltes <= 12 && r.rapid.punts === r.rapid.voltes * r.PT && r.rapid.clics >= 2 * r.rapid.voltes && r.rapid.quiet,
    `una bola de pressa el fa girar ${r.rapid.voltes} voltes, cada una ${r.PT.toLocaleString('ca')} (${r.rapid.punts.toLocaleString('ca')}), fa clic a cada mitja volta i s'acaba aturant`);
  diu(r.lent.voltes >= 1 && r.lent.voltes < r.rapid.voltes, `una de lenta, menys (${r.lent.voltes})`);
  diu(r.alCostat.voltes === 0 && r.alCostat.clics === 0, 'passant pel costat no gira');
  diu(r.dues.voltes > r.una.voltes, `passant-hi dues vegades seguides gira més (${r.dues.voltes} contra ${r.una.voltes})`);
  diu(r.tilt.voltes > 0 && r.tilt.punts === 0, 'amb TILT gira però no compta');
  await ctx.close();
}

// ===== AMB EL DIT, I EL FINAL =====
{
  const { ctx, p } = await obre();
  const toca = (tipus, id, x, y) => p.evaluate(([tipus, id, x, y]) => {
    const r = document.getElementById('game').getBoundingClientRect();
    document.getElementById('game').dispatchEvent(new PointerEvent(tipus, { pointerId: id, clientX: r.left + x * r.width, clientY: r.top + y * r.height, bubbles: true, pointerType: 'touch' }));
  }, [tipus, id, x, y]);
  await toca('pointerdown', 1, .2, .7);
  let e = await p.evaluate(() => PALES.map(q => q.premuda));
  await toca('pointerdown', 2, .8, .7);
  const dues = await p.evaluate(() => PALES.map(q => q.premuda));
  await toca('pointerup', 1, .2, .7);
  const una = await p.evaluate(() => PALES.map(q => q.premuda));
  await toca('pointerup', 2, .8, .7);
  const cap = await p.evaluate(() => PALES.map(q => q.premuda));
  diu(e.join() === 'true,false' && dues.join() === 'true,true' && una.join() === 'false,true' && cap.join() === 'false,false',
    'tocant la meitat esquerra puja la paleta esquerra, amb dos dits les dues alhora, i cada una baixa quan aixeques el seu dit');
  // els botons de sota
  const bt = await p.$('#b-dre'); const bb = await bt.boundingBox();
  await p.mouse.move(bb.x + 20, bb.y + 20); await p.mouse.down();
  const ambBoto = await p.evaluate(() => PALES[1].premuda); await p.mouse.up();
  diu(ambBoto && !(await p.evaluate(() => PALES[1].premuda)), 'el botó de sota també fa anar la paleta');
  // LLANÇA: s'encén mentre la bola espera; mantenir-lo carrega la molla i deixar-lo la treu
  const llest = await p.evaluate(() => document.getElementById('b-llanca').classList.contains('llest'));
  const bl = await (await p.$('#b-llanca')).boundingBox();
  await p.mouse.move(bl.x + 10, bl.y + 10); await p.mouse.down(); await p.waitForTimeout(500);
  const c = await p.evaluate(() => carrega); await p.mouse.up(); await p.waitForTimeout(150);
  e = await p.evaluate(() => ({ estat: bola.estat, vy: bola.vy, llest: document.getElementById('b-llanca').classList.contains('llest') }));
  diu(llest && c > .3 && e.estat === 'joc' && !e.llest, `LLANÇA s'encén quan la bola espera, mantenint-lo es carrega la molla (${Math.round(c * 100)}%) i deixant-lo la treu`);
  // la pausa
  await p.keyboard.press('KeyP'); const y0 = await p.evaluate(() => [bola.y, J.t]); await p.waitForTimeout(300);
  const y1 = await p.evaluate(() => [bola.y, J.t]); await p.keyboard.press('KeyP'); await p.waitForTimeout(200);
  const y2 = await p.evaluate(() => J.t);
  diu(y0.join() === y1.join() && y2 > y1[1], 'la pausa atura la bola i el rellotge, i torna a engegar');
  // el final: tres boles perdudes i la taula
  enviats.length = 0;
  // el sorteig, que no coincideixi (123.450 acaba en 3 als milers, i surt el 0)
  await p.evaluate(() => { Math.random = () => 0; J.punts = 123450; J.bola = 3; J.extres = 0; bola.estat = 'joc'; bola.x = 188; bola.y = 700; bola.vx = 0; bola.vy = 600; });
  await p.waitForTimeout(3800);
  await p.waitForTimeout(2600);
  for (let k = 0; k < 40 && !await p.$('#rec-ok') && !await p.$('#f-torna'); k++) await p.waitForTimeout(100);
  if (await p.$('#rec-ok')) await p.click('#rec-ok');
  await p.waitForSelector('#f-torna', { timeout: 6000 }).catch(() => {});
  const fi = await p.evaluate(() => ({ fi: J.fi, msg: document.getElementById('msg').innerText }));
  const env = enviats.find(x => /records\/milio$/.test(x.url));
  diu(fi.fi && /FI DE LA PARTIDA/.test(fi.msg) && env && env.punts === 123450, `perdent l'última bola s'acaba la partida i els punts van a la taula (${env && env.punts})`);
  await p.click('#f-torna'); await p.waitForTimeout(200);
  const nova = await p.evaluate(() => ({ fi: J.fi, punts: J.punts, bola: J.bola, msg: document.getElementById('msg').style.display }));
  diu(!nova.fi && nova.punts === 0 && nova.bola === 1 && nova.msg === 'none', 'TORNA A JUGAR en comença una altra');
  await ctx.close();
}

// ===== A 320 PX =====
for (const [w, h] of [[320, 568], [360, 640], [390, 844]]) {
  const { ctx, p } = await obre({ w, h });
  const r = await p.evaluate(() => {
    const c = document.getElementById('game').getBoundingClientRect(), ctl = document.getElementById('controls').getBoundingClientRect(), hud = document.getElementById('hud');
    const bts = [...document.querySelectorAll('#controls button')].map(x => x.getBoundingClientRect());
    return { cw: Math.round(c.width), ch: Math.round(c.height), dins: c.right <= innerWidth && ctl.bottom <= innerHeight && c.bottom <= ctl.top + 1,
      bts: bts.every(x => x.width >= 50 && x.height >= 44), mides: bts.map(x => Math.round(x.width) + '×' + Math.round(x.height)).join(' '), hud: hud.scrollWidth <= hud.clientWidth + 1, scroll: document.documentElement.scrollWidth <= innerWidth };
  });
  diu(r.dins && r.bts && r.hud && r.scroll, `a ${w} × ${h} hi cap tot (la taula fa ${r.cw} × ${r.ch} px, botons ${r.mides}) i el marcador va en una ratlla` + (r.dins && r.hud && r.scroll ? '' : ` [dins ${r.dins} marcador ${r.hud} amplada ${r.scroll}]`));
  await ctx.close();
}

// el caixó de dalt: els rodets diuen els punts, i passant dels deu milions
// se n'hi afegeix un (l'usuari hi va arribar i es quedava a 9.999.999)
for (const [w, h] of [[320, 568], [390, 844]]) {
  const { ctx, p } = await obre({ w, h });
  const llegeix = () => p.evaluate(() => {
    const v = document.querySelector('#caixo .vidre').getBoundingClientRect(), rs = [...document.querySelectorAll('#rodets .r')];
    const xs = rs.map(x => { const q = x.getBoundingClientRect(), i = x.firstChild.getBoundingClientRect(); return Math.round((q.top - i.top) / q.height) % 10; }).join('');
    return { xs, n: rs.length, dins: rs[0].getBoundingClientRect().left >= v.left && rs[rs.length - 1].getBoundingClientRect().right <= v.right };
  });
  const r = [];
  for (const punts of [1234000, 9999000, 10012000, 123456000]) {
    await p.evaluate(n => { J.punts = n; updateHUD(); }, punts);
    await p.waitForTimeout(700);
    const x = await llegeix();
    r.push({ punts, ...x, be: +x.xs === punts && x.n === Math.max(7, String(punts).length) && x.dins });
  }
  diu(r.every(x => x.be), `a ${w} px, els rodets de dalt diuen els punts i, passant dels deu milions, n'hi ha un més i hi caben (${r.map(x => x.xs).join(', ')})`);
  await ctx.close();
}

diu(errors.length === 0, errors.length ? 'error de JavaScript: ' + errors[0] : 'cap error de JavaScript');
console.log(malament ? `\n${malament} coses malament` : '\nLa Màquina del Milió, bé');
await b.close();
process.exit(malament ? 1 : 0);
