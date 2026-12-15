// ⚡ CARICAMENTO ISTANTANEO - Applica tema subito da localStorage
(function() {
  const temaSalvato = localStorage.getItem('tema') || 'light';
  document.documentElement.setAttribute('data-theme', temaSalvato);
})();

// Carica tema dal server
async function caricaTema() {
  const token = localStorage.getItem('token');
  if (!token) return;
  
  try {
    const response = await fetch(`${API_URL}/auth/me`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (response.ok) {
      const utente = await response.json();
      
      // Salva in localStorage
      localStorage.setItem('tema', utente.tema);
      
      applicaTema(utente.tema);
      console.log('Tema caricato:', utente.tema);
    }
  } catch (errore) {
    console.error('Errore caricamento tema:', errore);
  }
}

// Applica tema
function applicaTema(tema) {
  document.documentElement.setAttribute('data-theme', tema);
  
  // Aggiorna pulsanti attivi
  document.querySelectorAll('.theme-btn').forEach(btn => {
    btn.classList.remove('active');
  });
  
  const btnAttivo = document.querySelector(`.theme-btn.${tema}`);
  if (btnAttivo) {
    btnAttivo.classList.add('active');
  }
}

// Ultimo punto toccato o cliccato: da lì parte il cerchio del nuovo tema
let puntoTema = null;
document.addEventListener('pointerdown', (e) => { puntoTema = { x: e.clientX, y: e.clientY }; }, { passive: true, capture: true });

function applicaTemaConEffetto(tema) {
  const calma = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const attuale = document.documentElement.getAttribute('data-theme');
  if (!document.startViewTransition || calma || attuale === tema) {
    applicaTema(tema);
    return;
  }
  const x = puntoTema ? puntoTema.x : innerWidth / 2;
  const y = puntoTema ? puntoTema.y : innerHeight / 2;
  const raggio = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const radice = document.documentElement;
  radice.classList.add('vt-tema');
  const transizione = document.startViewTransition(() => applicaTema(tema));
  transizione.ready.then(() => {
    radice.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${raggio}px at ${x}px ${y}px)`] },
      { duration: 600, easing: 'cubic-bezier(.4, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' }
    );
  }).catch(() => {});
  transizione.finished.finally(() => radice.classList.remove('vt-tema'));
}

// Cambia tema
async function cambiaTema(tema) {
  const token = localStorage.getItem('token');
  if (!token) return;
  
  try {
    // ⚡ Salva subito in localStorage
    localStorage.setItem('tema', tema);
    
    // Applica subito visivamente (con il cerchio di colore, dove si può)
    applicaTemaConEffetto(tema);
    
    // Aggiorna sul server
    const response = await fetch(`${API_URL}/auth/me/tema`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ tema })
    });
    
    if (!response.ok) {
      console.error('Errore salvataggio tema sul server');
    }
    
    // Chiudi drawer se esiste
    const drawer = document.getElementById('themeDrawer');
    if (drawer) {
      drawer.classList.remove('active');
    }
  } catch (errore) {
    console.error('Errore cambio tema:', errore);
  }
}

// Toggle theme drawer
function toggleThemeDrawer() {
  const drawer = document.getElementById('themeDrawer');
  if (drawer) {
    drawer.classList.toggle('active');
  }
}

// Aggiungi selettore tema alla pagina (vecchia versione, probabilmente non usi più)
function aggiungiSelettoreTema() {
  const selector = document.createElement('div');
  selector.className = 'theme-selector';
  selector.innerHTML = `
    <h4>Tema</h4>
    <div class="theme-buttons">
      <button class="theme-btn light" onclick="cambiaTema('light')" title="Chiaro"></button>
      <button class="theme-btn dark" onclick="cambiaTema('dark')" title="Scuro"></button>
      <button class="theme-btn green" onclick="cambiaTema('green')" title="Verde"></button>
      <button class="theme-btn purple" onclick="cambiaTema('purple')" title="Viola"></button>
    </div>
  `;
  
  document.body.appendChild(selector);
}

// Inizializza tema
if (localStorage.getItem('token')) {
  caricaTema();
  // aggiungiSelettoreTema(); // ← Probabilmente non serve più se usi theme drawer
}
