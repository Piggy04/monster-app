let token = localStorage.getItem('token');

if (!token) {
  window.location.href = 'index.html';
}

const username = localStorage.getItem('username');
const ruolo = localStorage.getItem('ruolo');

document.addEventListener('DOMContentLoaded', () => {
  const nomeElement = document.getElementById('nomeUtente');
  if (nomeElement) {
    nomeElement.textContent = `Ciao, ${username}!`;
  }

  if (ruolo === 'admin') {
  const linkAdmin = document.getElementById('linkAdmin');
  const linkUsers = document.getElementById('linkUsers');
  const linkLogAdmin = document.getElementById('linkLogAdmin');
  if (linkAdmin) linkAdmin.style.display = 'block';
  if (linkUsers) linkUsers.style.display = 'block';
  if (linkLogAdmin) linkLogAdmin.style.display = 'block';
}

  caricaTema(); // ← Usa theme.js
  caricaLog();
});

// LOGOUT
function logout() {
  localStorage.clear();
  window.location.href = 'index.html';
}

// CARICA LOG ATTIVITÀ
async function caricaLog() {
  try {
    const response = await fetch(`${API_URL}/log?limite=100`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (response.ok) {
      const log = await response.json();
      mostraLog(log);
    } else {
      const container = document.getElementById('logContainer');
      container.innerHTML = '<p class="no-results">Errore nel caricamento</p>';
    }
  } catch (err) {
    console.error('Errore:', err);
    const container = document.getElementById('logContainer');
    container.innerHTML = '<p class="no-results">Errore nel caricamento</p>';
  }
}

// MOSTRA LOG: linea del tempo raggruppata per giorno
function mostraLog(log) {
  const container = document.getElementById('logContainer');

  if (log.length === 0) {
    container.innerHTML = '<p class="no-results">Ancora nessuna attività. Segna una lattina nella tua collezione e la vedrai comparire qui.</p>';
    return;
  }

  container.innerHTML = htmlLineaDelTempo(log, (item, ora) => `
    <div class="log-item" data-tipo="${escapeHtml(item.tipo)}" data-azione="${escapeHtml(item.azione)}">
      <div class="log-icon" aria-hidden="true"></div>
      <div class="log-content">
        <p class="log-descrizione">${escapeHtml(item.descrizione)}</p>
        <div class="log-meta"><span class="log-ora">${ora}</span></div>
      </div>
    </div>
  `);
}
