// Menu laterale unico per tutte le pagine (generato qui, non copiato in ogni HTML)
(function () {
  const ICONE = {
    collezione: '<path d="M8 3h8l1 2v14l-1 2H8l-1-2V5z"/><path d="M7 8h10M7 16h10"/>',
    bevute: '<path d="M13 2 5 14h6l-1 8 8-12h-6z"/>',
    amici: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.8a3.3 3.3 0 0 1 0 6.4M18 14.8c1.8.7 3 2.4 3.5 5.2"/>',
    attivita: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    profilo: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.4 4-6.5 8-6.5s7 2.1 8 6.5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
    contenuti: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
    utenti: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2.5"/><path d="M5.5 17c.6-2 1.8-3 3.5-3s2.9 1 3.5 3M15 9h3M15 13h3"/>',
    log: '<path d="M5 4h11l3 3v13H5z"/><path d="M9 10h6M9 14h6M9 18h3"/>',
    tasti: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h1M10 10h1M14 10h1M18 10h0M7 14h10"/>',
    esci: '<path d="M14 4h5v16h-5"/><path d="M10 8l-4 4 4 4M6 12h10"/>'
  };

  const VOCI = [
    { href: 'collezione.html', testo: 'La mia collezione', icona: 'collezione' },
    { href: 'bevute.html', testo: 'Bevute', icona: 'bevute' },
    { href: 'amici.html', testo: 'Amici', icona: 'amici', anche: ['collezione-amico.html'] },
    { href: 'attivita.html', testo: 'Attività', icona: 'attivita' },
    { href: 'anno.html', testo: 'Il tuo 2026', icona: 'attivita' },
    { href: 'profilo.html', testo: 'Profilo', icona: 'profilo' }
  ];

  const VOCI_ADMIN = [
    { href: 'admin.html', testo: 'Contenuti', icona: 'contenuti', id: 'linkAdmin' },
    { href: 'users.html', testo: 'Utenti', icona: 'utenti', id: 'linkUsers' },
    { href: 'log-admin.html', testo: 'Log utenti', icona: 'log', id: 'linkLogAdmin' }
  ];

  const TEMI = [
    { id: 'light', nome: 'Alluminio' },
    { id: 'dark', nome: 'Notte' },
    { id: 'green', nome: 'Menta' },
    { id: 'purple', nome: 'Ultra' }
  ];

  const icona = (nome) =>
    `<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true">${ICONE[nome]}</svg>`;

  // Pagina corrente, con o senza ".html" (Netlify serve anche /collezione)
  let pagina = location.pathname.split('/').pop() || 'collezione.html';
  if (!pagina.endsWith('.html')) pagina += '.html';

  // Luce dietro la voce attiva: con le transizioni tra pagine scivola sulla nuova voce
  const LUCE = '<span class="nav-luce" aria-hidden="true"></span>';

  const link = (v) => {
    const attivo = v.href === pagina || (v.anche || []).includes(pagina);
    return `<a href="${v.href}"${v.id ? ` id="${v.id}"` : ''}${attivo ? ' class="active" aria-current="page"' : ''}>${attivo ? LUCE : ''}${icona(v.icona)}<span>${v.testo}</span></a>`;
  };

  const isAdmin = localStorage.getItem('ruolo') === 'admin';
  const temaAttivo = localStorage.getItem('tema') || 'light';

  const html = `
    <a class="sidebar-brand" href="collezione.html" aria-label="SW Archive, vai alla collezione">
      <span class="brand-can" aria-hidden="true"></span>
      <span class="brand-text">SW Archive</span>
    </a>
    <nav aria-label="Navigazione principale">
      ${VOCI.map(link).join('')}
      <a href="chi-siamo.html"${pagina === 'chi-siamo.html' ? ' class="active" aria-current="page"' : ''}>${pagina === 'chi-siamo.html' ? LUCE : ''}${icona('info')}<span>Chi siamo</span></a>
    </nav>
    <nav class="nav-admin" aria-label="Amministrazione"${isAdmin ? '' : ' hidden'}>
      <p class="nav-titolo">Amministrazione</p>
      ${VOCI_ADMIN.map(link).join('')}
    </nav>
    <div class="sidebar-footer">
      <button type="button" class="nav-scorciatoie" onclick="apriScorciatoie()">${icona('tasti')}<span>Scorciatoie</span></button>
      <div class="theme-picker" role="group" aria-label="Tema">
        ${TEMI.map(t => `<button type="button" class="theme-btn ${t.id}${t.id === temaAttivo ? ' active' : ''}" onclick="cambiaTema('${t.id}')" title="${t.nome}" aria-label="Tema ${t.nome}"></button>`).join('')}
      </div>
      <button type="button" class="nav-esci nav-installa" data-installa hidden><svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 7v7M9 11l3 3 3-3M10 18h4"/></svg><span>Installa app</span></button>
      <button type="button" class="nav-esci" onclick="esciDallAccount()">${icona('esci')}<span>Esci</span></button>
    </div>`;

  const sidebar = document.createElement('aside');
  sidebar.className = 'sidebar';
  sidebar.id = 'sidebar';
  sidebar.innerHTML = html;

  const barra = document.createElement('header');
  barra.className = 'topbar';
  barra.innerHTML = `
    <button class="sidebar-toggle" id="sidebarToggle" type="button" onclick="toggleSidebar()" aria-label="Apri menu" aria-controls="sidebar" aria-expanded="false">
      <span></span><span></span><span></span>
    </button>
    <a class="sidebar-brand" href="collezione.html"><span class="brand-can" aria-hidden="true"></span><span class="brand-text">SW Archive</span></a>`;

  const overlay = document.createElement('div');
  overlay.className = 'sidebar-overlay';
  overlay.id = 'sidebarOverlay';
  overlay.addEventListener('click', () => toggleSidebar());

  document.body.prepend(barra, sidebar, overlay);
  document.body.classList.add('con-sidebar');

  // Mostra i link admin quando il ruolo viene confermato dal server
  window.mostraMenuAdmin = function (ruolo) {
    sidebar.querySelector('.nav-admin').hidden = ruolo !== 'admin';
  };
})();

function toggleSidebar(forza) {
  const sidebar = document.querySelector('.sidebar');
  const overlay = document.getElementById('sidebarOverlay');
  const bottone = document.getElementById('sidebarToggle');
  const apri = typeof forza === 'boolean' ? forza : !sidebar.classList.contains('open');

  sidebar.classList.toggle('open', apri);
  overlay.classList.toggle('active', apri);
  document.body.classList.toggle('sidebar-open', apri);
  if (bottone) {
    bottone.setAttribute('aria-expanded', String(apri));
    bottone.setAttribute('aria-label', apri ? 'Chiudi menu' : 'Apri menu');
  }
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.body.classList.contains('sidebar-open')) toggleSidebar(false);
});

// ===== PANNELLO SCORCIATOIE =====
// Spiega dove sono le scorciatoie (diverse su Android, iPhone e computer)
// e offre comunque dei collegamenti rapidi che funzionano ovunque.
function apriScorciatoie() {
  let dialog = document.getElementById('scorciatoieDialog');
  if (!dialog) {
    const ua = navigator.userAgent;
    const iPhone = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const android = /Android/i.test(ua);
    const installata = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

    let telefono;
    if (android) {
      telefono = installata
        ? '<p>Tieni premuta l\'icona di <strong>SW Archive</strong> nella schermata Home: compare un menu con Collezione, Bevute, Valore collezione e Il tuo 2026. Puoi anche trascinare una voce sulla Home per avere un\'icona tutta sua.</p><p>Se il menu non compare ancora, Android può impiegare fino a un giorno per aggiornare l\'app: in alternativa disinstallala e reinstallala da Chrome.</p>'
        : '<p>Le scorciatoie compaiono tenendo premuta l\'icona dell\'app, ma solo dopo averla installata: in Chrome apri il menu ⋮ e scegli <strong>Installa app</strong> (o "Aggiungi a schermata Home").</p>';
    } else if (iPhone) {
      telefono = '<p>Su iPhone Apple non permette le scorciatoie tenendo premuta l\'icona delle app web. Usa i collegamenti rapidi qui sopra, che fanno la stessa cosa.</p>';
    } else {
      telefono = '<p>Su Android: installa l\'app da Chrome, poi tieni premuta la sua icona nella Home per aprire direttamente Collezione, Bevute, Valore collezione o Il tuo 2026. Su iPhone non sono disponibili: usa i collegamenti rapidi qui sopra.</p>';
    }

    dialog = document.createElement('dialog');
    dialog.id = 'scorciatoieDialog';
    dialog.className = 'scorciatoie-dialog';
    dialog.setAttribute('aria-labelledby', 'scorciatoieTitolo');
    dialog.innerHTML = `
      <h2 id="scorciatoieTitolo">Scorciatoie</h2>
      <p>Per arrivare subito dove ti serve.</p>
      <h3>Collegamenti rapidi</h3>
      <div class="scorciatoie-rapide">
        <a href="collezione.html">La mia collezione</a>
        <a href="bevute.html">Registra una bevuta</a>
        <a href="collezione.html#valore">Valore collezione</a>
        <a href="anno.html">Il tuo 2026</a>
      </div>
      <h3>Dall'icona dell'app sul telefono</h3>
      ${telefono}
      <h3>Da tastiera (computer)</h3>
      <ul>
        <li><kbd>/</kbd> nella collezione porta il cursore nella ricerca</li>
        <li><kbd>Esc</kbd> svuota la ricerca e chiude foto e menu</li>
        <li><kbd>?</kbd> apre questo pannello da qualsiasi pagina</li>
      </ul>
      <button type="button" class="scorciatoie-chiudi" onclick="this.closest('dialog').close()">Chiudi</button>`;
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    document.body.appendChild(dialog);
  }
  if (document.body.classList.contains('sidebar-open')) toggleSidebar(false);
  if (!dialog.open) dialog.showModal();
}

// "?" apre il pannello (non mentre si scrive in un campo)
document.addEventListener('keydown', (e) => {
  const inCampo = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable;
  if (e.key === '?' && !inCampo && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    apriScorciatoie();
  }
});

function esciDallAccount() {
  const tema = localStorage.getItem('tema');
  localStorage.clear();
  if (tema) localStorage.setItem('tema', tema);
  window.location.href = 'index.html';
}
