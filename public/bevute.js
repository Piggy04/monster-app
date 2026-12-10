let tutteVarianti = [];
let bevuteOriginali = [];
let periodoAttivo = 'tutto';

const RENDER_API = 'https://monster-app-ocdj.onrender.com/api';
const token = localStorage.getItem('token');

if (!token) {
  window.location.href = 'index.html';
}

const username = localStorage.getItem('username');
const ruolo = localStorage.getItem('ruolo');


// ===== CARICA STATISTICHE =====
async function caricaStatistiche() {
  try {
    const res = await fetch(`${RENDER_API}/bevute/statistiche`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (!res.ok) throw new Error('Errore statistiche');
    
    const stats = await res.json();
    
    // ✅ AGGIORNA TUTTE LE CARD
    const totali = document.getElementById('statTotali') || document.getElementById('totaleTotali');
    const caffeina = document.getElementById('statCaffeina') || document.getElementById('totaleCaffeina');
    const calorie = document.getElementById('statCalorie') || document.getElementById('totaleCalorie');
    const zuccheri = document.getElementById('statZuccheri') || document.getElementById('totaleZuccheri');
    
    if (totali) totali.textContent = stats.totali || 0;
    if (caffeina) caffeina.textContent = Math.round(stats.caffeinaTotale || 0) + ' mg';
    if (calorie) calorie.textContent = Math.round(stats.calorieTotali || 0) + ' kcal';
    if (zuccheri) zuccheri.textContent = Math.round(stats.zuccheriTotali || 0) + ' g';
    
    // Aggiorna anche oggi, settimana, mese se esistono
    const oggi = document.getElementById('totaleOggi');
    const settimana = document.getElementById('totaleSettimana');
    const mese = document.getElementById('totaleMese');
    
    if (oggi) oggi.textContent = stats.oggi || 0;
    if (settimana) settimana.textContent = stats.settimana || 0;
    if (mese) mese.textContent = stats.mese || 0;
    
    console.log('Statistiche aggiornate:', stats);
    
  } catch(e) {
    console.error('Errore statistiche:', e);
  }
}


// ===== CARICA BEVUTE =====
async function caricaBevute() {
  try {
    const res = await fetch(`${RENDER_API}/bevute`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (!res.ok) throw new Error(`Errore ${res.status}`);
    
    bevuteOriginali = await res.json();
    
    console.log('📊 Bevute caricate:', bevuteOriginali.length);
    
    caricaStatistiche();
    applicaFiltri();
    
  } catch (e) {
    console.error('Errore caricamento bevute:', e);
    document.getElementById('bevuteContainer').innerHTML = 
      `<p class="no-results">Errore: ${escapeHtml(e.message)}</p>`;
  }
}

// ===== FILTRI TEMPORALI =====
function filtraPeriodo(periodo) {
  periodoAttivo = periodo;
  
  document.querySelectorAll('.filtri-box button').forEach(btn => {
    btn.classList.remove('active');
  });
  
  const btnId = `btn${periodo.charAt(0).toUpperCase() + periodo.slice(1)}`;
  const btnElement = document.getElementById(btnId);
  if (btnElement) btnElement.classList.add('active');
  
  applicaFiltri();
}

function filtraPerData(bevute) {
  const oggi = new Date();
  oggi.setHours(0, 0, 0, 0);
  
  return bevute.filter(b => {
    const dataBevuta = new Date(b.data);
    dataBevuta.setHours(0, 0, 0, 0);
    
    if (periodoAttivo === 'tutto') return true;
    
    if (periodoAttivo === 'oggi') {
      return dataBevuta.getTime() === oggi.getTime();
    }
    
    if (periodoAttivo === 'settimana') {
      const setteGiorniFa = new Date(oggi);
      setteGiorniFa.setDate(oggi.getDate() - 7);
      return dataBevuta >= setteGiorniFa;
    }
    
    if (periodoAttivo === 'mese') {
      const treintaGiorniFa = new Date(oggi);
      treintaGiorniFa.setDate(oggi.getDate() - 30);
      return dataBevuta >= treintaGiorniFa;
    }
    
    return true;
  });
}

// ===== APPLICA FILTRI + ORDINAMENTO + RICERCA =====
function applicaFiltri() {
  let risultato = [...bevuteOriginali];
  
  risultato = filtraPerData(risultato);
  
  const query = document.getElementById('ricercaBevuta')?.value.toLowerCase() || '';
  if (query) {
    risultato = risultato.filter(b => {
      const nomeVariante = b.varianteId?.nome?.toLowerCase() || '';
      const nomeLattina = b.varianteId?.lattina_id?.nome?.toLowerCase() || '';
      const note = b.note?.toLowerCase() || '';
      
      return nomeVariante.includes(query) || 
             nomeLattina.includes(query) || 
             note.includes(query);
    });
  }
  
  const ordine = document.getElementById('selectOrdinamento')?.value || 'data-desc';
  
  if (ordine === 'data-desc') {
    risultato.sort((a, b) => new Date(b.data) - new Date(a.data));
  } else if (ordine === 'data-asc') {
    risultato.sort((a, b) => new Date(a.data) - new Date(b.data));
  } else if (ordine === 'categoria') {
    risultato.sort((a, b) => {
      const catA = a.varianteId?.lattina_id?.nome || '';
      const catB = b.varianteId?.lattina_id?.nome || '';
      return catA.localeCompare(catB);
    });
  }
  
  mostraBevute(risultato);
}

// ===== MOSTRA BEVUTE RAGGRUPPATE PER VARIANTE =====
function mostraBevute(bevute) {
  const container = document.getElementById('bevuteContainer');
  
  if (bevute.length === 0) {
    container.innerHTML = '<p class="no-results">Nessuna bevuta in questo periodo. Registra la prossima lattina che apri.</p>';
    return;
  }
  
  // Raggruppa per varianteId
  const raggruppate = {};
  
  bevute.forEach(b => {
    const varId = b.varianteId?._id || 'sconosciuta';
    
    if (!raggruppate[varId]) {
      raggruppate[varId] = {
        varianteId: varId,
        nome: b.varianteId?.nome || 'Monster',
        lattinaNome: b.varianteId?.lattina_id?.nome || '',
        immagine: b.varianteId?.immagine || '',
        caffeina: b.varianteId?.caffeina_mg || 0,
        calorie: b.varianteId?.calorie_kcal || 0,
        zuccheri: b.varianteId?.zuccheri_g || 0,
        conteggio: 0,
        bevuteIds: [],
        ultimaData: null,
        ultimaOra: null,
        note: b.note || ''
      };
    }
    
    raggruppate[varId].conteggio++;
    raggruppate[varId].bevuteIds.push(b._id);
    
    // Salva data/ora più recente
    if (!raggruppate[varId].ultimaData || new Date(b.data) > new Date(raggruppate[varId].ultimaData)) {
      raggruppate[varId].ultimaData = b.data;
      raggruppate[varId].ultimaOra = b.ora;
      if (b.note) raggruppate[varId].note = b.note;
    }
  });
  
  const lista = Object.values(raggruppate);
  
  // Ordina per data più recente
  lista.sort((a, b) => new Date(b.ultimaData) - new Date(a.ultimaData));
  
  let html = '';
  
  lista.forEach(item => {
    const nomeCompleto = item.lattinaNome ? `${item.lattinaNome} - ${item.nome}` : item.nome;
    
    const data = new Date(item.ultimaData);
    const dataStr = data.toLocaleDateString('it-IT');
    const oraStr = (item.ultimaOra || data.toLocaleTimeString('it-IT')).slice(0, 5);
    
    html += `
      <div class="bevuta-card">
        <div class="bevuta-immagine">
          ${urlSicuro(item.immagine)
            ? `<img src="${escapeHtml(urlSicuro(item.immagine))}" class="bevuta-foto" alt="" onclick="apriModalImmagine(${jsArg(urlSicuro(item.immagine))})">`
            : '<div class="variante-img-placeholder bevuta-segnaposto" aria-hidden="true"></div>'}
        </div>
        <div class="bevuta-nome">${escapeHtml(nomeCompleto)}</div>
        <div class="bevuta-info">
          <span>Ultima il ${escapeHtml(dataStr)} alle ${escapeHtml(oraStr)}</span>
          ${item.caffeina ? `<span>${Number(item.caffeina) || 0} mg caffeina</span>` : ''}
          ${item.calorie ? `<span>${Number(item.calorie) || 0} kcal</span>` : ''}
          ${item.zuccheri ? `<span>${Number(item.zuccheri) || 0} g zuccheri</span>` : ''}
          ${item.note ? `<span class="bevuta-note">“${escapeHtml(item.note)}”</span>` : ''}
        </div>
        <div class="conteggio-badge" title="Volte che l'hai bevuta">×${Number(item.conteggio) || 0}</div>
        <div class="bevuta-azioni">
          <button type="button" onclick="decrementaBevuta(${jsArg(item.bevuteIds[item.bevuteIds.length - 1])})" aria-label="Togli l'ultima bevuta di ${escapeHtml(nomeCompleto)}" title="Togli l'ultima">−</button>
          <button type="button" onclick="incrementaBevuta(${jsArg(item.varianteId)})" aria-label="Registra un'altra ${escapeHtml(nomeCompleto)}" title="Registrane un'altra">+</button>
        </div>
      </div>
    `;
  });
  
  container.innerHTML = html;
}

// ===== DECREMENTA BEVUTA (rimuovi ultima) =====
async function decrementaBevuta(bevutaId) {
  if (!bevutaId) return alert('Nessuna bevuta da eliminare');
  
  if (!confirm('Rimuovere l\'ultima bevuta?')) return;
  
  try {
    const res = await fetch(`${RENDER_API}/bevute/${bevutaId}`, { 
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (res.ok) {
      caricaBevute();
    } else {
      alert('Errore eliminazione');
    }
  } catch (e) {
    console.error('Errore decrementa:', e);
    alert('Errore rete');
  }
}


// ===== INCREMENTA BEVUTA (aggiungi un'altra della stessa variante) =====
async function incrementaBevuta(varianteId) {
  if (!varianteId) return alert('Variante non trovata');
  
  try {
    const res = await fetch(`${RENDER_API}/bevute`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ varianteId })
    });
    
    if (res.ok) {
      caricaBevute();
    } else {
      alert('Errore nel salvataggio');
    }
  } catch(e) { 
    console.error('Errore incrementa:', e);
    alert('Errore rete');
  }
}

// ===== ELIMINA BEVUTA =====
async function eliminaBevuta(bevutaId) {
  if (!confirm('Eliminare questa bevuta?')) return;
  
  try {
    const res = await fetch(`${RENDER_API}/bevute/${bevutaId}`, { 
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (res.ok) {
      caricaBevute();
    } else {
      alert('Errore eliminazione');
    }
  } catch (e) {
    console.error('Errore eliminazione:', e);
    alert('Errore rete');
  }
}

// ===== CARICA VARIANTI PER MODAL =====
async function caricaVariantiPerModal() {
  try {
    console.log('Caricamento varianti...');
    
    const res = await fetch(`${RENDER_API}/monster-varianti`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    
    tutteVarianti = await res.json();
    
    console.log('Varianti caricate:', tutteVarianti.length);
    
    // Mostra alcune varianti per debug
    if (tutteVarianti.length > 0) {
      console.log('Esempio variante:', tutteVarianti[0]);
    }
    
  } catch(e) {
    console.error('Errore caricamento varianti:', e);
    alert('Impossibile caricare le varianti. Riprova.');
  }
}


// ===== FILTRO VARIANTI NEL MODAL =====
function filtraVarianti() {
  const query = document.getElementById('ricercaVariante').value.toLowerCase().trim();
  const risultati = document.getElementById('risultatiRicerca');
  
  console.log('Ricerca:', query, '| Varianti disponibili:', tutteVarianti.length);
  
  if (!query || query.length < 2) {
    risultati.style.display = 'none';
    return;
  }
  
  if (tutteVarianti.length === 0) {
    risultati.innerHTML = '<div class="risultato-item" style="pointer-events: none; opacity: 0.6;">Caricamento varianti...</div>';
    risultati.style.display = 'block';
    caricaVariantiPerModal();
    return;
  }
  
  const match = tutteVarianti.filter(v => {
    const nomeVariante = (v.nome || '').toLowerCase();
    const nomeLattina = (v.lattina_id?.nome || '').toLowerCase();
    
    return nomeVariante.includes(query) || nomeLattina.includes(query);
  });
  
  console.log('Trovate:', match.length, 'varianti');
  
  if (match.length === 0) {
    risultati.innerHTML = '<div class="risultato-item" style="pointer-events: none; opacity: 0.6;">Nessun risultato</div>';
    risultati.style.display = 'block';
    return;
  }
  
  risultati.innerHTML = match.slice(0, 15).map(v => {
    const nomeLattina = v.lattina_id?.nome || 'Monster';
    const nomeVariante = v.nome || 'Sconosciuta';
    
    return `
      <div class="risultato-item" onclick="selezionaVariante(${jsArg(v._id)}, ${jsArg(nomeVariante)}, ${jsArg(nomeLattina)})">
        <strong>${escapeHtml(nomeLattina)}</strong> - ${escapeHtml(nomeVariante)}
      </div>
    `;
  }).join('');
  
  risultati.style.display = 'block';
}



function selezionaVariante(id, nomeVariante, nomeLattina) {
  document.getElementById('selectVariante').value = id;
  document.getElementById('ricercaVariante').value = `${nomeLattina} - ${nomeVariante}`;
  document.getElementById('risultatiRicerca').style.display = 'none';
}

async function apriModalNuovaBevuta() {
  document.getElementById('modalNuovaBevuta').style.display = 'block';
  
  // Carica varianti se non ci sono
  if (tutteVarianti.length === 0) {
    await caricaVariantiPerModal();
  }
  
  console.log('Modal aperto, varianti disponibili:', tutteVarianti.length);
}


function chiudiModalNuovaBevuta() {
  document.getElementById('modalNuovaBevuta').style.display = 'none';
  document.getElementById('formNuovaBevuta').reset();
  document.getElementById('risultatiRicerca').style.display = 'none';
}

async function gestisciSubmitBevuta(e) {
  e.preventDefault();
  const varianteId = document.getElementById('selectVariante').value;
  const note = document.getElementById('inputNote').value;
  
  if (!varianteId) return alert('Seleziona una Monster!');
  
  try {
    const res = await fetch(`${RENDER_API}/bevute`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ varianteId, note })
    });
    
    if (res.ok) {
      chiudiModalNuovaBevuta();
      caricaBevute();
      alert('Bevuta registrata.');
    } else {
      const err = await res.json().catch(() => ({}));
      alert('' + (err.errore || 'Errore server'));
    }
  } catch(err) {
    console.error('Submit errore:', err);
    alert('Errore rete');
  }
}

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => {
  const nomeElement = document.getElementById('nomeUtente');
  if (nomeElement) nomeElement.textContent = `Ciao, ${username}!`;
  
  const form = document.getElementById('formNuovaBevuta');
  if (form) form.addEventListener('submit', gestisciSubmitBevuta);
  
  window.onclick = (e) => {
    if (e.target.id === 'modalNuovaBevuta') chiudiModalNuovaBevuta();
  };
  
  caricaBevute();
});

// Mostra un'immagine a tutto schermo (clic o Esc per chiudere)
function apriModalImmagine(src) {
  if (!src) return;
  const modal = document.createElement('div');
  modal.className = 'modal-img active';
  const img = document.createElement('img');
  img.className = 'img-modal-content';
  img.src = src;
  img.alt = '';
  modal.appendChild(img);
  const chiudi = () => { modal.remove(); document.removeEventListener('keydown', suEsc); };
  const suEsc = (e) => { if (e.key === 'Escape') chiudi(); };
  modal.addEventListener('click', chiudi);
  document.addEventListener('keydown', suEsc);
  document.body.appendChild(modal);
}
