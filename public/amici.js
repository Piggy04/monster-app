let token = localStorage.getItem('token');
if (!token) window.location.href = 'index.html';

document.addEventListener('DOMContentLoaded', async () => {
  if (localStorage.getItem('ruolo') === 'admin') {
    ['linkAdmin','linkUsers','linkLogAdmin'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = 'block';
    });
  }
  await caricaAmici();
});

function mostraTab(tab) {
  document.querySelectorAll('.amici-tab-content').forEach(t => t.style.display = 'none');
  document.querySelectorAll('.amici-tab').forEach(t => t.classList.remove('active'));
  
  document.getElementById(`tab${tab.charAt(0).toUpperCase() + tab.slice(1)}`).style.display = 'block';
  document.querySelector(`.amici-tab[data-tab="${tab}"]`).classList.add('active');
  
  if (tab === 'amici') caricaAmici();
  if (tab === 'richieste') caricaRichieste();
}

async function caricaAmici() {
  try {
    const res = await fetch(`${API_URL}/amici`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return;
    
    const amici = await res.json();
    const container = document.getElementById('amiciList');
    
    if (amici.length === 0) {
      container.innerHTML = `
        <div class="amici-vuoto">
          <h3>Nessun amico, per ora</h3>
          <p>Cerca altri collezionisti per confrontare i vostri scaffali.</p>
          <button class="btn-primary" onclick="mostraTab('ricerca')">Trova persone</button>
        </div>`;
      return;
    }
    
    container.innerHTML = amici.map(amico => `
      <div class="amico-card">
        <div class="amico-chi">
          <img src="${escapeHtml(avatarDi(amico))}" alt="" onerror="this.onerror=null;this.src=${jsArg(avatarPredefinito(amico.username))}">
          <div>
            <h4>${escapeHtml(amico.username)}</h4>
          </div>
        </div>
        <div class="btn-group">
          <button class="btn-view" onclick="visualizzaCollezione(${jsArg(amico._id)},${jsArg(amico.username)})">Apri lo scaffale</button>
          <button class="btn-link-pericolo" onclick="rimuoviAmico(${jsArg(amico._id)},${jsArg(amico.username)})">Rimuovi</button>
        </div>
      </div>
    `).join('');
  } catch(e) {
    document.getElementById('amiciList').innerHTML = '<p>Non è stato possibile caricare gli amici. Ricarica la pagina.</p>';
  }
}

async function cercaUtenti() {
  const input = document.getElementById('ricercaUsername').value;
  if (input.length < 2) return;
  
  try {
    const res = await fetch(`${API_URL}/amici/ricerca/${encodeURIComponent(input)}`, { headers: { Authorization: `Bearer ${token}` } });
    const utenti = await res.json();
    const container = document.getElementById('risultatiRicerca');
    
    container.innerHTML = utenti.map(u => `
      <div class="amico-card">
        <div class="amico-chi">
          <img src="${escapeHtml(avatarDi(u))}" alt="">
          <h4>${escapeHtml(u.username)}</h4>
        </div>
        <button class="btn-add-friend" onclick="inviarichiesta(${jsArg(u._id)})">Chiedi l'amicizia</button>
      </div>
    `).join('') || '<p>Nessuno con questo nome.</p>';
  } catch(e) {}
}

async function caricaRichieste() {
  try {
    const [ricevute, inviate] = await Promise.all([
      fetch(`${API_URL}/amici/richieste/ricevute`, { headers: { Authorization: `Bearer ${token}` } }).then(r=>r.json()),
      fetch(`${API_URL}/amici/richieste/inviate`, { headers: { Authorization: `Bearer ${token}` } }).then(r=>r.json())
    ]);
    
    document.getElementById('richiesteRicevute').innerHTML = ricevute.map(r=>`
      <div class="amico-card">
        <h4>${escapeHtml(r.mittente_id?.username)}</h4>
        <div class="btn-group">
          <button class="btn-mini btn-accept" onclick="accettarichiesta(${jsArg(r._id)})">Accetta</button>
          <button class="btn-mini btn-reject" onclick="rifiutarichiesta(${jsArg(r._id)})">Rifiuta</button>
        </div>
      </div>
    `).join('') || '<p>Nessuna richiesta.</p>';
    
    document.getElementById('richiesteInviate').innerHTML = inviate.map(r=>`
      <div class="amico-card">
        <h4>${escapeHtml(r.destinatario_id?.username)}</h4>
        <button class="btn-mini btn-cancel" onclick="annullarichiesta(${jsArg(r._id)})">Annulla</button>
      </div>
    `).join('') || '<p>Nessuna richiesta.</p>';
  } catch(e) {}
}

async function inviarichiesta(id) { 
  try {
    const res = await fetch(`${API_URL}/amici/richiesta`, {
      method: 'POST', headers: {'Content-Type':'application/json', Authorization: `Bearer ${token}`},
      body: JSON.stringify({destinatario_id: id})
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return alert(err.errore || 'Errore');
    }
    alert('Richiesta inviata!'); mostraTab('richieste');
  } catch(e) { alert('Errore'); }
}

async function accettarichiesta(id) { 
  await fetch(`${API_URL}/amici/accetta/${id}`, {method:'PUT', headers:{Authorization:`Bearer ${token}`}});
  alert('Amico aggiunto!'); mostraTab('amici'); 
}

async function rifiutarichiesta(id) { 
  await fetch(`${API_URL}/amici/rifiuta/${id}`, {method:'PUT', headers:{Authorization:`Bearer ${token}`}}); 
  caricaRichieste(); 
}

async function annullarichiesta(id) { 
  await fetch(`${API_URL}/amici/${id}`, {method:'DELETE', headers:{Authorization:`Bearer ${token}`}}); 
  caricaRichieste(); 
}

async function rimuoviAmico(id, nome) {
  if(confirm(`Rimuovere ${nome}?`)) {
    await fetch(`${API_URL}/amici/rimuovi/${id}`, {method:'DELETE', headers:{Authorization:`Bearer ${token}`}});
    alert('Rimosso'); caricaAmici();
  }
}

function visualizzaCollezione(id, nome) {
  window.location.href = `collezione-amico?amico=${id}&username=${encodeURIComponent(nome)}`;
}



function avatarPredefinito(username) {
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(username || '?')}&size=50&background=2c3e50&color=fff`;
}

function avatarDi(utente) {
  return urlSicuro(utente.avatar) || avatarPredefinito(utente.username);
}
