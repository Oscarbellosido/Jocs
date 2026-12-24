const CACHE = 'jocs-v247';
const FILES = [
  '/Jocs/',
  '/Jocs/index.html',
  '/Jocs/records.js',
  '/Jocs/tetris.html',
  '/Jocs/comecocos.html',
  '/Jocs/space_invaders.html',
  '/Jocs/asteroid_belt_joc.html',
  '/Jocs/breakout.html',
  '/Jocs/missile_command.html',
  '/Jocs/lunar_lander.html',
  '/Jocs/galaxian.html',
  '/Jocs/frogger.html',
  '/Jocs/battlezone.html',
  '/Jocs/centipede.html',
  '/Jocs/pong.html',
  '/Jocs/donkey_kong.html',
  '/Jocs/crazy_climber.html',
  '/Jocs/dig_dug.html',
  '/Jocs/qbert.html',
  '/Jocs/tempest.html',
  '/Jocs/defender.html',
  '/Jocs/galaga.html',
  '/Jocs/pole_position.html',
  '/Jocs/moon_patrol.html',
  '/Jocs/track_field.html',
  '/Jocs/sindria.html',
  '/Jocs/nibbler.html',
  '/Jocs/amunt.html',
  '/Jocs/boles.html',
  '/Jocs/balanca.html',
  '/Jocs/xifres.html',
  '/Jocs/caixa.html',
  '/Jocs/estel.html',
  '/Jocs/paraula.html',
  '/Jocs/fils.html',
  '/Jocs/lletres.html',
  '/Jocs/encreuats.html',
  '/Jocs/ram.html',
  '/Jocs/garbuix.html',
  '/Jocs/dades/paraules.txt',
  '/Jocs/impremta.html',
  '/Jocs/rotllana.html',
  '/Jocs/abecedari.html',
  '/Jocs/conquesta.html',
  '/Jocs/colles.html',
  '/Jocs/escacs.html',
  '/Jocs/dames.html',
  '/Jocs/botifarra.html',
  '/Jocs/penjat.html',
  '/Jocs/milio.html',
  '/Jocs/quadres.html',
  '/Jocs/trencaclosques.html',
  '/Jocs/sopa.html',
  '/Jocs/poble.html',
  '/Jocs/tresor.html',
  '/Jocs/temple.html',
  '/Jocs/gofra.html',
  '/Jocs/dades/formes.txt',
  '/Jocs/dades/formes9.txt',
  '/Jocs/thumbs/tetris.png',
  '/Jocs/thumbs/comecocos.png',
  '/Jocs/thumbs/space_invaders.png',
  '/Jocs/thumbs/asteroids.png',
  '/Jocs/thumbs/breakout.png',
  '/Jocs/thumbs/missile_command.png',
  '/Jocs/thumbs/lunar_lander.png',
  '/Jocs/thumbs/galaxian.png',
  '/Jocs/thumbs/frogger.png',
  '/Jocs/thumbs/battlezone.png',
  '/Jocs/thumbs/centipede.png',
  '/Jocs/thumbs/pong.png',
  '/Jocs/thumbs/donkey_kong.png',
  '/Jocs/thumbs/crazy_climber.png',
  '/Jocs/thumbs/dig_dug.png',
  '/Jocs/thumbs/qbert.png',
  '/Jocs/thumbs/tempest.png',
  '/Jocs/thumbs/defender.png',
  '/Jocs/thumbs/galaga.png',
  '/Jocs/thumbs/pole_position.png',
  '/Jocs/thumbs/track_field.png',
  '/Jocs/thumbs/sindria.png',
  '/Jocs/thumbs/nibbler.png',
  '/Jocs/thumbs/amunt.png',
  '/Jocs/thumbs/boles.png',
  '/Jocs/thumbs/balanca.png',
  '/Jocs/thumbs/xifres.png',
  '/Jocs/thumbs/caixa.png',
  '/Jocs/thumbs/estel.png',
  '/Jocs/thumbs/paraula.png',
  '/Jocs/thumbs/fils.png',
  '/Jocs/thumbs/lletres.png',
  '/Jocs/thumbs/encreuats.png',
  '/Jocs/thumbs/ram.png',
  '/Jocs/thumbs/garbuix.png',
  '/Jocs/thumbs/impremta.png',
  '/Jocs/thumbs/rotllana.png',
  '/Jocs/thumbs/abecedari.png',
  '/Jocs/thumbs/conquesta.png',
  '/Jocs/thumbs/colles.png',
  '/Jocs/thumbs/escacs.png',
  '/Jocs/thumbs/dames.png',
  '/Jocs/thumbs/botifarra.png',
  '/Jocs/thumbs/penjat.png',
  '/Jocs/thumbs/milio.png',
  '/Jocs/thumbs/quadres.png',
  '/Jocs/thumbs/trencaclosques.png',
  '/Jocs/thumbs/sopa.png',
  '/Jocs/thumbs/poble.png',
  '/Jocs/thumbs/tresor.png',
  '/Jocs/thumbs/temple.png',
  '/Jocs/thumbs/gofra.png',
  '/Jocs/icon-192.png',
  '/Jocs/icon-512.png'
];

// El "cache: reload" es important: sense ell, en desar-se els fitxers d'una
// versio nova el navegador els hi podia posar des de la seva propia memoria,
// o sigui la versio VELLA, i et quedaves amb el joc antic encara que la
// versio hagues canviat. Aixi els demana sempre de nou.
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(
    c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  e.respondWith(
    fetch(e.request)
      .then(r => {
        const clone = r.clone();
        caches.open(CACHE).then(c => c.put(e.request, clone));
        return r;
      })
      .catch(() => caches.match(e.request))
  );
});
