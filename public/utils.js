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
  } catch(e) {
    console.log('Utils: utente non admin o errore fetch');
  }
}

// Esegui al caricamento pagina
document.addEventListener('DOMContentLoaded', mostraLinkAdmin);
