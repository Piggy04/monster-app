let token = localStorage.getItem('token');
let datiCollezione = [];

if (!token) {
  window.location.href = 'index.html';
}

const username = localStorage.getItem('username');
const ruolo = localStorage.getItem('ruolo');

let deferredPrompt;

document.addEventListener('DOMContentLoaded', () => {
  console.log('DOMContentLoaded');

  // UTENTE
  const nomeElement = document.getElementById('nomeUtente');
  if (nomeElement) {
    let badgeHtml = '';
    if (ruolo === 'admin') badgeHtml = '<span class="role-badge role-admin">Admin</span>';
    else if (ruolo === 'beta') badgeHtml = '<span class="role-badge role-beta">Beta tester</span>';
    nomeElement.innerHTML = `Ciao, ${escapeHtml(username)}! ${badgeHtml}`;
  }

  // PWA INSTALL
  const installButton = document.getElementById('installButton');
  window.addEventListener('beforeinstallprompt', (e) => {
    console.log('App installabile!');
    e.preventDefault();
    deferredPrompt = e;
    if (installButton) installButton.style.display = 'block';
  });

  if (installButton) {
    installButton.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      console.log(`Utente ha scelto: ${outcome}`);
      deferredPrompt = null;
      installButton.style.display = 'none';
    });
  }

  window.addEventListener('appinstalled', () => {
    console.log('App installata!');
    if (installButton) installButton.style.display = 'none';
    deferredPrompt = null;
  });

  caricaTema();
  caricaCollezione();
  caricaStatistiche();
});

// LOGOUT
function logout() {
  localStorage.clear();
  window.location.href = 'index.html';
}

// CARICA COLLEZIONE CON CACHE
async function caricaCollezione() {
  const cacheKey = 'collezione-cache';
  const cacheTimeKey = 'collezione-timestamp';
  const cacheExpiry = 5 * 60 * 1000; // 5 minuti
  
  try {
    const cachedData = localStorage.getItem(cacheKey);
    const cachedTime = localStorage.getItem(cacheTimeKey);
    
    if (cachedData && cachedTime) {
      const elapsed = Date.now() - parseInt(cachedTime);
      
      if (elapsed < cacheExpiry) {
        console.log('📦 Caricamento da cache (istantaneo)');
        datiCollezione = JSON.parse(cachedData);
        inizializzaFiltri(datiCollezione);
        mostraCollezione(datiCollezione);
        return;
      } else {
        console.log('⏰ Cache scaduta, ricarico...');
      }
    }
    
    console.log('🌐 Caricamento dal server...');
    const response = await fetch(`${API_URL}/collezione/completa`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (!response.ok) throw new Error('Errore caricamento');
    
    datiCollezione = await response.json();
    localStorage.setItem(cacheKey, JSON.stringify(datiCollezione));
    localStorage.setItem(cacheTimeKey, Date.now().toString());
    console.log('Dati salvati in cache');
    
    inizializzaFiltri(datiCollezione);
    mostraCollezione(datiCollezione);
  } catch (errore) {
    console.error('Errore:', errore);
    const container = document.getElementById('collezioneContainer');
    if (container) container.innerHTML = '<p>Errore nel caricamento della collezione</p>';
  }
}

function invalidaCache() {
  localStorage.removeItem('collezione-cache');
  localStorage.removeItem('collezione-timestamp');
  console.log('Cache invalidata');
}

function inizializzaFiltri(categorie) {
  const container = document.getElementById('categorieCheckboxes');
  if (!container) return;
  
  container.innerHTML = '';
  categorie.forEach(categoria => {
    const div = document.createElement('div');
    div.className = 'categoria-checkbox';
    div.innerHTML = `
      <input 
        type="checkbox" 
        id="cat_${categoria._id}" 
        value="${categoria._id}"
        checked
        onchange="applicaFiltri()"
      >
      <label for="cat_${categoria._id}">${escapeHtml(categoria.nome)}</label>
    `;
    container.appendChild(div);
  });
}

function applicaFiltri() {
  const ricerca = document.getElementById('ricercaInput').value.toLowerCase();
  const filtroStato = document.getElementById('filtroStato').value;
  
  const categorieSel = [];
  document.querySelectorAll('#categorieCheckboxes input:checked').forEach(checkbox => {
    categorieSel.push(checkbox.value);
  });
  
  const datiFiltrati = JSON.parse(JSON.stringify(datiCollezione));
  
  const risultato = datiFiltrati.filter(categoria => {
    if (!categorieSel.includes(categoria._id)) return false;
    
    categoria.lattine = categoria.lattine.filter(lattina => {
      const nomeLattinaMatch = lattina.nome.toLowerCase().includes(ricerca);
      
      if (nomeLattinaMatch && !ricerca) {
        if (filtroStato) {
          lattina.varianti = lattina.varianti.filter(variante => {
            if (filtroStato === 'possedute') return variante.posseduta;
            if (filtroStato === 'mancanti') return !variante.posseduta;
            return true;
          });
        }
        return lattina.varianti.length > 0;
      }
      
      if (nomeLattinaMatch && ricerca) {
        if (filtroStato) {
          lattina.varianti = lattina.varianti.filter(variante => {
             if (filtroStato === 'possedute') return variante.posseduta;
             if (filtroStato === 'mancanti') return !variante.posseduta;
             return true;
          });
        }
        return lattina.varianti.length > 0;
      }
      
      lattina.varianti = lattina.varianti.filter(variante => {
        const nomeVarianteMatch = variante.nome.toLowerCase().includes(ricerca);
        
        if (ricerca && !nomeVarianteMatch) return false;
        
        if (filtroStato) {
          if (filtroStato === 'possedute') return variante.posseduta;
          if (filtroStato === 'mancanti') return !variante.posseduta;
        }
        
        return true;
      });
      
      return lattina.varianti.length > 0;
    });
    
    return categoria.lattine.length > 0;
  });
  
  mostraCollezione(risultato);
}

function selezionatutte() {
  document.querySelectorAll('#categorieCheckboxes input').forEach(checkbox => {
    checkbox.checked = true;
  });
  applicaFiltri();
}

function deselezionatutte() {
  document.querySelectorAll('#categorieCheckboxes input').forEach(checkbox => {
    checkbox.checked = false;
  });
  applicaFiltri();
}

function mostraCollezione(dati) {
  const container = document.getElementById('collezioneContainer');
  container.innerHTML = '';

  if (dati.length === 0) {
    container.innerHTML = '<p class="no-results">Nessuna lattina corrisponde ai filtri. Prova a cambiare ricerca o categorie.</p>';
    return;
  }

  dati.forEach(categoria => {
    const divCategoria = document.createElement('section');
    divCategoria.className = 'categoria';
    divCategoria.id = `categoria-${categoria._id}`;

    let possedute = 0;
    let totali = 0;
    let htmlLattine = '';

    categoria.lattine.forEach(lattina => {
      const nPossedute = lattina.varianti.filter(v => v.posseduta).length;
      possedute += nPossedute;
      totali += lattina.varianti.length;

      const htmlVarianti = lattina.varianti.map(variante => htmlVariante(variante)).join('');

      htmlLattine += `
        <div class="lattina">
          <div class="lattina-testa">
            <h3>${escapeHtml(lattina.nome)}</h3>
            <span class="lattina-conteggio">${nPossedute}/${lattina.varianti.length}</span>
          </div>
          <div class="varianti-shelf-wrapper">
            <div class="varianti-shelf">
              ${htmlVarianti}
            </div>
          </div>
        </div>
      `;
    });

    divCategoria.innerHTML = `
      <button type="button" class="categoria-header" onclick="toggleCategoria('${categoria._id}')" aria-expanded="true" aria-controls="contenuto-${categoria._id}">
        <span class="toggle-icon" id="icon-${categoria._id}" aria-hidden="true"></span>
        <h2>${escapeHtml(categoria.nome)}</h2>
        <span class="categoria-count">${possedute} di ${totali}</span>
      </button>
      <div class="categoria-content" id="contenuto-${categoria._id}">
        ${htmlLattine}
      </div>
    `;

    container.appendChild(divCategoria);
  });
}

// Una lattina sullo scaffale: a colori se la possiedi, sagoma tratteggiata se manca
function htmlVariante(variante) {
  const id = variante._id;
  const posseduta = !!variante.posseduta;
  const piena = variante.stato === 'piena';
  const src = urlSicuro(variante.immagine);

  const imgHtml = src
    ? `<img src="${escapeHtml(src)}" alt="" class="variante-img" loading="lazy" onclick="apriModalImmagine(${jsArg(src)})">`
    : '<div class="variante-img-placeholder" aria-hidden="true"></div>';

  return `
    <div class="variante ${posseduta ? 'variante-posseduta' : ''}" data-id="${escapeHtml(id)}">
      <div class="variante-immagine">${imgHtml}</div>
      <div class="variante-nome">${escapeHtml(variante.nome)}</div>
      <div class="variante-controlli">
        <label class="chip-possesso" for="check-${escapeHtml(id)}">
          <input type="checkbox" id="check-${escapeHtml(id)}" ${posseduta ? 'checked' : ''} onchange="toggleVariante(${jsArg(id)})">
          <span>Ce l'ho</span>
        </label>
        <div class="stato-toggle ${posseduta ? '' : 'disabled'}" id="toggle-${escapeHtml(id)}">
          <label class="switch" title="Lattina piena o vuota">
            <input type="checkbox" ${piena ? 'checked' : ''} ${posseduta ? '' : 'disabled'} onchange="cambiaStato(${jsArg(id)}, this.checked)" aria-label="Piena">
            <span class="slider ${piena ? 'piena' : 'vuota'}"></span>
          </label>
          <span class="stato-label" aria-hidden="true"></span>
        </div>
      </div>
    </div>
  `;
}

function toggleCategoria(categoriaId) {
  const categoria = document.getElementById(`categoria-${categoriaId}`);
  
  const chiusa = categoria.classList.toggle('collapsed');
  const bottone = categoria.querySelector('.categoria-header');
  if (bottone) bottone.setAttribute('aria-expanded', String(!chiusa));
}

async function toggleVariante(varianteId) {
  const checkbox = document.getElementById(`check-${varianteId}`);
  const posseduta = checkbox.checked;
  
  try {
    const response = await fetch(`${API_URL}/collezione/possesso`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ variante_id: varianteId, posseduta })
    });
    
    if (response.ok) {
      datiCollezione.forEach(categoria => {
        categoria.lattine.forEach(lattina => {
          lattina.varianti.forEach(variante => {
            if (variante._id === varianteId) {
              variante.posseduta = posseduta;
            }
          });
        });
      });
      
      const varianteCard = checkbox.closest('.variante');
      const toggle = document.getElementById(`toggle-${varianteId}`);
      const toggleInput = toggle.querySelector('input[type="checkbox"]');
      
      if (posseduta) {
        varianteCard.classList.add('variante-posseduta', 'appena-aggiunta');
        toggle.classList.remove('disabled');
        toggleInput.disabled = false;
      } else {
        varianteCard.classList.remove('variante-posseduta', 'appena-aggiunta');
        toggle.classList.add('disabled');
        toggleInput.disabled = true;
        toggleInput.checked = false;
        const slider = toggle.querySelector('.slider');
        if (slider) {
          slider.className = 'slider vuota';
        }
        await cambiaStato(varianteId, false);
      }
      
      caricaStatistiche();
    } else {
      checkbox.checked = !posseduta;
      alert('Errore nell\'aggiornamento');
    }
  } catch (err) {
    console.error('Errore:', err);
    checkbox.checked = !posseduta;
    alert('Errore nell\'aggiornamento');
  }
}

async function cambiaStato(varianteId, isPiena) {
  const stato = isPiena ? 'piena' : 'vuota';
  
  try {
    const slider = document.querySelector(`#toggle-${varianteId} .slider`);
    if (slider) {
      slider.className = `slider ${stato}`;
    }
    
    const response = await fetch(`${API_URL}/collezione/stato/${varianteId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ stato })
    });
    
    if (response.ok) {
      datiCollezione.forEach(categoria => {
        categoria.lattine.forEach(lattina => {
          lattina.varianti.forEach(variante => {
            if (variante._id === varianteId) {
              variante.stato = stato;
            }
          });
        });
      });
    } else {
      alert('Errore nel cambio stato');
      if (slider) {
        slider.className = `slider ${isPiena ? 'vuota' : 'piena'}`;
      }
      const toggleInput = document.querySelector(`#toggle-${varianteId} input[type="checkbox"]`);
      if (toggleInput) {
        toggleInput.checked = !isPiena;
      }
    }
  } catch (err) {
    console.error('Errore:', err);
    alert('Errore nel cambio stato');
    if (slider) {
      slider.className = `slider ${isPiena ? 'vuota' : 'piena'}`;
    }
    const toggleInput = document.querySelector(`#toggle-${varianteId} input[type="checkbox"]`);
    if (toggleInput) {
      toggleInput.checked = !isPiena;
    }
  }
}

async function caricaStatistiche() {
  try {
    const response = await fetch(`${API_URL}/statistiche`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    if (response.ok) {
      mostraContatore(await response.json());
    } else {
      console.error('Errore statistiche:', response.status);
    }
  } catch (err) {
    console.error('Errore caricamento statistiche:', err);
  }
}

function apriModalImmagine(src) {
  const modal = document.getElementById('modalImmagine');
  const img = document.getElementById('immagineModal');
  img.src = src;
  modal.classList.add('active');
}

function chiudiModalImmagine() {
  const modal = document.getElementById('modalImmagine');
  modal.classList.remove('active');
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    chiudiModalImmagine();
  }
});

// Contatore nell'intestazione: una tacca per ogni variante, piena se la possiedi
function mostraContatore(stats) {
  const box = document.getElementById('contatoreCollezione');
  if (!box) return;

  const totali = Number(stats.variantiTotali) || 0;
  const possedute = Math.min(Number(stats.variantiPossedute) || 0, totali);

  const tacche = document.getElementById('contatoreTacche');
  tacche.innerHTML = '';
  for (let i = 0; i < totali; i++) {
    const t = document.createElement('span');
    if (i < possedute) {
      t.className = 'piena';
      t.style.setProperty('--i', Math.round(i * Math.min(30, 900 / Math.max(possedute, 1))));
    }
    tacche.appendChild(t);
  }

  document.getElementById('contatoreVarianti').textContent = possedute;
  document.getElementById('contatoreTotale').textContent = totali;
  document.getElementById('contatoreMostri').textContent =
    `${stats.mostriPosseduti || 0} mostri su ${stats.mostriTotali || 0}`;
  box.hidden = false;
}
