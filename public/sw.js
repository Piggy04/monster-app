// Cambia la versione per scartare la cache vecchia dopo un aggiornamento
const CACHE_NAME = 'sw-archive-v12';
const urlsToCache = [
  '/',
  '/index.html',
  '/collezione.html',
  '/collezione-amico.html',
  '/amici.html',
  '/attivita.html',
  '/bevute.html',
  '/profilo.html',
  '/chi-siamo.html',
  '/anno.html',
  '/anno.js',
  '/style.css',
  '/config.js',
  '/theme.js',
  '/sidebar.js',
  '/utils.js',
  '/scroll.js',
  '/auth.js',
  '/collezione.js',
  '/collezione-amico.js',
  '/amici.js',
  '/attivita.js',
  '/bevute.js',
  '/profilo.js',
  '/chi-siamo.js',
  '/notifications.js',
  '/pwa.js',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/fonts/barlow-latin-400-normal.woff2',
  '/fonts/barlow-latin-500-normal.woff2',
  '/fonts/barlow-latin-600-normal.woff2',
  '/fonts/barlow-latin-700-normal.woff2',
  '/fonts/barlow-condensed-latin-700-normal.woff2',
  '/fonts/barlow-condensed-latin-800-normal.woff2'
];

// Installazione: salva i file per l'uso offline (un file mancante non blocca tutto)
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.allSettled(urlsToCache.map(url => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

// Attivazione: elimina le cache delle versioni precedenti
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(nomi => Promise.all(nomi.filter(n => n !== CACHE_NAME).map(n => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

// Fetch: prima la rete (così gli aggiornamenti arrivano subito), cache se offline.
// Le chiamate API e le richieste verso altri domini non passano dalla cache.
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then(risposta => {
        if (risposta.ok) {
          const copia = risposta.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copia));
        }
        return risposta;
      })
      .catch(() => caches.match(event.request).then(r => r || caches.match('/index.html')))
  );
});

// 🔔 PUSH - Ricevi notifiche
self.addEventListener('push', function(event) {
  console.log('🔔 Push ricevuto:', event);
  
  if (!event.data) {
    console.warn('Push senza dati');
    return;
  }
  
  try {
    const data = event.data.json();
    console.log('📦 Dati notifica:', data);
    
    const options = {
      body: data.body,
      icon: data.icon || '/icons/icon-192.png',
      badge: data.badge || '/icons/badge-96.png',
      vibrate: [200, 100, 200],
      tag: data.data?.tipo || 'default',
      requireInteraction: false,
      data: data.data
    };
    
    event.waitUntil(
      self.registration.showNotification(data.title, options)
    );
  } catch(e) {
    console.error('Errore parsing notifica:', e);
  }
});


// 🖱️ CLICK su notifica
self.addEventListener('notificationclick', function(event) {
  console.log('🖱️ Click su notifica:', event.action);
  
  event.notification.close();
  
  if (event.action === 'close') {
    return; // Chiudi e basta
  }
  
  // Apri l'app
  const urlToOpen = new URL('/', self.location.origin).href;
  
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUnattached: true })
      .then(windowClients => {
        // Se c'è già una finestra aperta, focusla
        for (let client of windowClients) {
          if (client.url === urlToOpen && 'focus' in client) {
            return client.focus();
          }
        }
        // Altrimenti apri nuova finestra
        if (clients.openWindow) {
          return clients.openWindow(urlToOpen);
        }
      })
  );
});
