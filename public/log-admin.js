const token = localStorage.getItem('token');
const ruolo = localStorage.getItem('ruolo');
const username = localStorage.getItem('username');

if (!token) {
  window.location.href = 'index.html';
}

document.addEventListener('DOMContentLoaded', () => {
  const nomeElement = document.getElementById('nomeUtente');
  if (nomeElement) {
    nomeElement.textContent = `Ciao, ${username}!`;
  }

  if (ruolo !== 'admin') {
    alert('Accesso riservato agli admin');
    window.location.href = 'collezione.html';
    return;
  }

  caricaTema();
  caricaUtenti();
  caricaLogAdmin();
});

function logout() {
  localStorage.clear();
  window.location.href = 'index.html';
}

// CARICA LISTA UTENTI PER FILTRO
async function caricaUtenti() {
  try {
    const response = await fetch(`${API_URL}/users`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (response.ok) {
      const utenti = await response.json();
      const select = document.getElementById('filtroUtente');
      
      utenti.forEach(utente => {
        const option = document.createElement('option');
        option.value = utente._id;
        option.textContent = `${utente.username} (${utente.email})`;
        select.appendChild(option);
      });
    }
  } catch (err) {
    console.error('Errore caricamento utenti:', err);
  }
}

// CARICA LOG ADMIN
async function caricaLogAdmin() {
  try {
    const userId = document.getElementById('filtroUtente').value;
    const limite = document.getElementById('limite').value;
    
    let url = `${API_URL}/log/admin/tutti?limite=${limite}`;
    if (userId) {
      url += `&userId=${userId}`;
    }
    
    const response = await fetch(url, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (response.ok) {
      const log = await response.json();
      mostraLogAdmin(log);
    } else {
      const container = document.getElementById('logAdminContainer');
      container.innerHTML = '<p class="no-results">Errore nel caricamento</p>';
    }
  } catch (err) {
    console.error('Errore:', err);
    const container = document.getElementById('logAdminContainer');
    container.innerHTML = '<p class="no-results">Errore nel caricamento</p>';
  }
}

// MOSTRA LOG ADMIN
function mostraLogAdmin(log) {
  const container = document.getElementById('logAdminContainer');

  if (log.length === 0) {
    container.innerHTML = '<p class="no-results">Nessuna attività per questo filtro.</p>';
    return;
  }

  const nomiTipo = { variante: 'Collezione', collezione: 'Bevute', amico: 'Amici', account: 'Account' };

  container.innerHTML = htmlLineaDelTempo(log, (item, ora) => {
    const utenteNome = item.utente_id ? item.utente_id.username : 'Utente eliminato';
    return `
      <div class="log-item-admin" data-tipo="${escapeHtml(item.tipo)}" data-azione="${escapeHtml(item.azione)}">
        <div class="log-icon" aria-hidden="true"></div>
        <div class="log-content">
          <p class="log-user"><strong>${escapeHtml(utenteNome)}</strong></p>
          <p class="log-descrizione">${escapeHtml(item.descrizione)}</p>
          <div class="log-meta">
            <span class="log-ora">${ora}</span>
            <span class="log-tipo">${escapeHtml(nomiTipo[item.tipo] || item.tipo)}</span>
          </div>
        </div>
      </div>
    `;
  });
}

