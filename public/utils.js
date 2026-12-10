// utils.js (API_URL è definito in config.js)

async function mostraLinkAdmin() {
  try {
    const token = localStorage.getItem('token');
    
    if (!token) return; // Non loggato
    
    const res = await fetch(`${API_URL}/users/me`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    if (!res.ok) return;
    
    const utente = await res.json();
    
    // Allinea il ruolo salvato con quello vero e mostra il menu admin solo agli admin
    if (utente.ruolo) localStorage.setItem('ruolo', utente.ruolo);
    if (typeof mostraMenuAdmin === 'function') mostraMenuAdmin(utente.ruolo);
    mostraFunzioniBeta(utente.ruolo);
  } catch(e) {
    console.log('Utils: utente non admin o errore fetch');
  }
}

// Esegui al caricamento pagina
document.addEventListener('DOMContentLoaded', mostraLinkAdmin);

// Funzioni riservate: un elemento con data-solo-beta si vede solo a Beta tester e Admin
function mostraFunzioniBeta(ruolo) {
  const ammesso = ruolo === 'beta' || ruolo === 'admin';
  document.documentElement.classList.toggle('utente-beta', ammesso);
}
// Mostra subito in base al ruolo salvato, poi si riallinea con il server
mostraFunzioniBeta(localStorage.getItem('ruolo'));
