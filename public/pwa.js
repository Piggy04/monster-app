// App installabile (PWA): registra il service worker e gestisce il pulsante "Installa app".
// Ogni elemento con l'attributo data-installa diventa un pulsante di installazione:
// - Android / Chrome / Edge: apre la finestra di installazione del browser
// - iPhone / iPad (Safari): mostra le istruzioni "Condividi → Aggiungi alla schermata Home"
// Il pulsante resta nascosto se l'app è già installata o se il browser non la supporta.
(function () {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(err => console.warn('Service worker non registrato:', err));
  }

  const installata = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  let promptInstallazione = null;

  const pulsanti = () => document.querySelectorAll('[data-installa]');
  const mostraPulsanti = (visibili) => pulsanti().forEach(b => { b.hidden = !visibili; });

  function istruzioniIOS() {
    let modal = document.getElementById('modalInstallaIOS');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'modalInstallaIOS';
      modal.className = 'modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.setAttribute('aria-labelledby', 'titoloInstallaIOS');
      modal.innerHTML = `
        <div class="modal-content installa-ios">
          <button type="button" class="close" aria-label="Chiudi">&times;</button>
          <h2 id="titoloInstallaIOS">Installa SW Archive</h2>
          <ol>
            <li>Tocca il pulsante <strong>Condividi</strong>
              <svg class="icona-condividi" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/></svg>
              nella barra di Safari.</li>
            <li>Scorri e scegli <strong>Aggiungi alla schermata Home</strong>.</li>
            <li>Tocca <strong>Aggiungi</strong>: l'icona comparirà tra le tue app.</li>
          </ol>
          <p class="aiuto">Le notifiche su iPhone funzionano solo aprendo l'app dall'icona (iOS 16.4 o successivo).</p>
        </div>`;
      const chiudi = () => { modal.style.display = 'none'; };
      modal.querySelector('.close').addEventListener('click', chiudi);
      modal.addEventListener('click', e => { if (e.target === modal) chiudi(); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape') chiudi(); });
      document.body.appendChild(modal);
    }
    modal.style.display = 'block';
  }

  async function installa() {
    if (promptInstallazione) {
      promptInstallazione.prompt();
      const scelta = await promptInstallazione.userChoice;
      promptInstallazione = null;
      if (scelta.outcome === 'accepted') mostraPulsanti(false);
    } else if (isIOS) {
      istruzioniIOS();
    }
  }

  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    promptInstallazione = e;
    if (!installata) mostraPulsanti(true);
  });

  window.addEventListener('appinstalled', () => {
    promptInstallazione = null;
    mostraPulsanti(false);
  });

  function collega() {
    pulsanti().forEach(b => b.addEventListener('click', installa));
    // Su iPhone non esiste la finestra del browser: mostriamo subito le istruzioni
    if (isIOS && !installata) mostraPulsanti(true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', collega);
  } else {
    collega();
  }
})();
