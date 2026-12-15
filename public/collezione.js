let token = localStorage.getItem('token');
let datiCollezione = [];
let valoriCollezione = null; // { valori: { varianteId: { valore, campioni, link, ... } }, ... }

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
  caricaValore();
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
        applicaFiltri();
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
    applicaFiltri();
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
  
  // Striscia scorrevole: "Tutte" oppure una sola categoria alla volta
  // Riprende la categoria scelta l'ultima volta, se esiste ancora
  let scelta = container.querySelector('input:checked')?.value ?? localStorage.getItem('filtro-categoria') ?? '';
  if (!categorie.some(c => c._id === scelta)) scelta = '';
  const statoSalvato = localStorage.getItem('filtro-stato');
  const selStato = document.getElementById('filtroStato');
  if (selStato && statoSalvato !== null && [...selStato.options].some(o => o.value === statoSalvato)) selStato.value = statoSalvato;
  container.innerHTML = '';
  [{ _id: '', nome: 'Tutte' }, ...categorie].forEach(categoria => {
    const div = document.createElement('div');
    div.className = 'categoria-checkbox';
    const id = `cat_${categoria._id || 'tutte'}`;
    div.innerHTML = `
      <input type="radio" name="categoriaFiltro" id="${id}" value="${escapeHtml(categoria._id)}"
        ${categoria._id === scelta ? 'checked' : ''} onchange="applicaFiltri(); this.parentElement.scrollIntoView({behavior:'smooth', block:'nearest', inline:'center'})">
      <label for="${id}">${escapeHtml(categoria.nome)}</label>
    `;
    container.appendChild(div);
  });
}

function applicaFiltri() {
  const ricerca = document.getElementById('ricercaInput').value.toLowerCase();
  const filtroStato = document.getElementById('filtroStato').value;
  
  const categoriaScelta = document.querySelector('#categorieCheckboxes input:checked')?.value || '';
  localStorage.setItem('filtro-categoria', categoriaScelta);
  localStorage.setItem('filtro-stato', filtroStato);
  
  const datiFiltrati = JSON.parse(JSON.stringify(datiCollezione));
  
  const risultato = datiFiltrati.filter(categoria => {
    if (categoriaScelta && categoria._id !== categoriaScelta) return false;
    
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


function mostraCollezione(dati) {
  const container = document.getElementById('collezioneContainer');
  container.innerHTML = '';

  if (dati.length === 0) {
    container.innerHTML = '<p class="no-results">Nessuna lattina corrisponde ai filtri. Prova a cambiare ricerca o categorie.</p>';
    return;
  }

  // Solo al primo disegno della pagina i LED dei ripiani si accendono in sequenza
  const primaVolta = !container.dataset.acceso;
  container.dataset.acceso = '1';
  let indiceVano = 0;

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
        <div class="lattina ${nPossedute === lattina.varianti.length ? 'lattina-completa' : ''}" style="--i:${Math.min(indiceVano++, 10)}">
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

    const perc = totali ? Math.round(possedute / totali * 100) : 0;
    if (totali && possedute === totali) divCategoria.classList.add('categoria-completa');
    divCategoria.innerHTML = `
      <button type="button" class="categoria-header" onclick="toggleCategoria('${categoria._id}')" aria-expanded="true" aria-controls="contenuto-${categoria._id}">
        <span class="toggle-icon" id="icon-${categoria._id}" aria-hidden="true"></span>
        <h2>${escapeHtml(categoria.nome)}</h2>
        <span class="categoria-count">${possedute} di ${totali}</span>
      </button>
      <div class="categoria-barra" aria-hidden="true"><span style="width:${perc}%"></span></div>
      <div class="categoria-content" id="contenuto-${categoria._id}">
        ${htmlLattine}
      </div>
    `;

    container.appendChild(divCategoria);
  });

  if (primaVolta) {
    container.classList.add('accensione');
    setTimeout(() => container.classList.remove('accensione'), 2400);
  }
}

// Lattine possedute che seguono il puntatore (solo mouse, niente se l'utente riduce le animazioni)
(function inclinaLattine() {
  const puoi = window.matchMedia('(hover: hover) and (pointer: fine)');
  const calma = window.matchMedia('(prefers-reduced-motion: reduce)');
  let attiva = null;
  let frame = 0;

  const azzera = () => {
    if (attiva) { attiva.style.removeProperty('--rx'); attiva.style.removeProperty('--ry'); }
    attiva = null;
  };

  document.addEventListener('pointermove', (e) => {
    if (!puoi.matches || calma.matches || e.pointerType !== 'mouse') return;
    const box = e.target.closest?.('.variante-posseduta .variante-immagine');
    const img = box && box.querySelector('.variante-img, .variante-img-placeholder');
    if (img !== attiva) azzera();
    if (!img) return;
    attiva = img;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const r = box.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      img.style.setProperty('--ry', `${(x * 24).toFixed(1)}deg`);
      img.style.setProperty('--rx', `${(-y * 12).toFixed(1)}deg`);
    });
  }, { passive: true });
})();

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
      ${htmlChipValore(id)}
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
      
      salvaCache();
      const varianteCard = checkbox.closest('.variante');
      const toggle = document.getElementById(`toggle-${varianteId}`);
      const toggleInput = toggle.querySelector('input[type="checkbox"]');
      
      if (posseduta) {
        varianteCard.classList.add('variante-posseduta', 'appena-aggiunta');
        toggle.classList.remove('disabled');
        toggleInput.disabled = false;
        aggiornaConteggi(varianteCard, true);
      } else {
        varianteCard.classList.remove('variante-posseduta', 'appena-aggiunta');
        toggle.classList.add('disabled');
        toggleInput.disabled = true;
        toggleInput.checked = false;
        const slider = toggle.querySelector('.slider');
        if (slider) {
          slider.className = 'slider vuota';
        }
        aggiornaConteggi(varianteCard, false);
        await cambiaStato(varianteId, false);
      }
      
      caricaStatistiche();
      aggiornaValore();
    } else {
      checkbox.checked = !posseduta;
      mostraToast('Errore nell\'aggiornamento, riprova', 'errore');
    }
  } catch (err) {
    console.error('Errore:', err);
    checkbox.checked = !posseduta;
    alert('Errore nell\'aggiornamento');
  }
}

async function cambiaStato(varianteId, isPiena) {
  const stato = isPiena ? 'piena' : 'vuota';
  const slider = document.querySelector(`#toggle-${varianteId} .slider`);

  try {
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
      salvaCache();
    } else {
      mostraToast('Errore nel cambio stato, riprova', 'errore');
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
    mostraToast('Errore nel cambio stato, riprova', 'errore');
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
  const ricerca = document.getElementById('ricercaInput');
  if (e.key === 'Escape') {
    chiudiModalImmagine();
    // Esc nella ricerca la svuota
    if (ricerca && document.activeElement === ricerca && ricerca.value) {
      ricerca.value = '';
      applicaFiltri();
    }
  }
  // "/" da qualsiasi punto porta il cursore nella ricerca
  const inCampo = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  if (e.key === '/' && !inCampo && ricerca) {
    e.preventDefault();
    ricerca.focus();
  }
});

// Contatore nell'intestazione: una tacca per ogni variante, piena se la possiedi
function mostraContatore(stats) {
  const box = document.getElementById('contatoreCollezione');
  if (!box) return;

  const totali = Number(stats.variantiTotali) || 0;
  const possedute = Math.min(Number(stats.variantiPossedute) || 0, totali);

  // Una barra sola, sottile, con la percentuale
  const tacche = document.getElementById('contatoreTacche');
  const perc = totali ? Math.round(possedute / totali * 100) : 0;
  tacche.innerHTML = `<span class="contatore-riempimento" style="width:${perc}%"></span>`;
  tacche.dataset.perc = `${perc}%`;

  contaFinoA(document.getElementById('contatoreVarianti'), possedute);
  document.getElementById('contatoreTotale').textContent = totali;
  document.getElementById('contatoreMostri').textContent =
    `${stats.mostriPosseduti || 0} mostri su ${stats.mostriTotali || 0}`;
  box.hidden = false;
}

// Il numero sale fino al valore nuovo (subito, se l'utente riduce le animazioni)
function contaFinoA(el, arrivo) {
  const partenza = Number(el.textContent) || 0;
  if (partenza === arrivo || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = arrivo;
    return;
  }
  const durata = Math.min(900, 250 + Math.abs(arrivo - partenza) * 25);
  const inizio = performance.now();
  const passo = (ora) => {
    const t = Math.min(1, (ora - inizio) / durata);
    const facile = 1 - Math.pow(1 - t, 3);
    el.textContent = Math.round(partenza + (arrivo - partenza) * facile);
    if (t < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

// Salva lo stato aggiornato nella cache locale, così ricaricando la pagina
// non ricompaiono le lattine di prima della modifica
function salvaCache() {
  try {
    localStorage.setItem('collezione-cache', JSON.stringify(datiCollezione));
    localStorage.setItem('collezione-timestamp', Date.now().toString());
  } catch (e) { /* spazio pieno: pazienza, ricarica dal server */ }
}

// Ricalcola i conteggi di lattina e categoria dopo un "Ce l'ho" e festeggia i completamenti
function aggiornaConteggi(card, aggiunta) {
  const lattina = card.closest('.lattina');
  const sezione = card.closest('.categoria');
  if (!lattina || !sezione) return;

  const lTot = lattina.querySelectorAll('.variante').length;
  const lHo = lattina.querySelectorAll('.variante.variante-posseduta').length;
  const lConto = lattina.querySelector('.lattina-conteggio');
  if (lConto) lConto.textContent = `${lHo}/${lTot}`;
  const eraCompleta = lattina.classList.contains('lattina-completa');
  lattina.classList.toggle('lattina-completa', lHo === lTot);

  const cTot = sezione.querySelectorAll('.variante').length;
  const cHo = sezione.querySelectorAll('.variante.variante-posseduta').length;
  const cConto = sezione.querySelector('.categoria-count');
  if (cConto) cConto.textContent = `${cHo} di ${cTot}`;
  const barra = sezione.querySelector('.categoria-barra span');
  if (barra) barra.style.width = `${cTot ? Math.round(cHo / cTot * 100) : 0}%`;
  const catEraCompleta = sezione.classList.contains('categoria-completa');
  sezione.classList.toggle('categoria-completa', cHo === cTot);

  if (!aggiunta) return;
  const nomeCat = sezione.querySelector('.categoria-header h2')?.textContent || '';
  const nomeLat = lattina.querySelector('.lattina-testa h3')?.textContent || '';
  if (cHo === cTot && !catEraCompleta) {
    mostraToast(`Categoria ${nomeCat} completata! 🏆`, 'festa');
    coriandoli(card);
  } else if (lHo === lTot && !eraCompleta && lTot > 1) {
    mostraToast(`Hai tutte le varianti di ${nomeLat}! 🎉`, 'festa');
    coriandoli(card);
  }
}

// Messaggio breve in basso, al posto dei vecchi alert
function mostraToast(testo, tipo = '') {
  let box = document.getElementById('toastBox');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toastBox';
    box.className = 'toast-box';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    document.body.appendChild(box);
  }
  const t = document.createElement('div');
  t.className = `toast ${tipo ? 'toast-' + tipo : ''}`;
  t.textContent = testo;
  box.appendChild(t);
  setTimeout(() => t.classList.add('esce'), 3200);
  setTimeout(() => t.remove(), 3700);
}

// Pioggia di coriandoli dalla lattina appena completata
function coriandoli(origine) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = origine.getBoundingClientRect();
  const colori = ['var(--accent)', 'var(--signal)', 'var(--ok)', '#F5C518', 'var(--danger)'];
  for (let i = 0; i < 40; i++) {
    const c = document.createElement('span');
    c.className = 'coriandolo';
    c.style.left = `${r.left + r.width / 2}px`;
    c.style.top = `${r.top + r.height / 3}px`;
    c.style.background = colori[i % colori.length];
    const ang = Math.random() * Math.PI * 2;
    const dist = 80 + Math.random() * 160;
    c.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
    c.style.setProperty('--dy', `${Math.sin(ang) * dist - 60}px`);
    c.style.setProperty('--rot', `${Math.random() * 720 - 360}deg`);
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 1200);
  }
}

// "Caccia": pesca a caso una variante che ti manca e portala in vista
function pescaMancante() {
  const mancanti = [...document.querySelectorAll('#collezioneContainer .variante:not(.variante-posseduta)')];
  if (!mancanti.length) {
    mostraToast('Qui non ti manca niente: collezione completa! 🏆', 'festa');
    return;
  }
  const scelta = mancanti[Math.floor(Math.random() * mancanti.length)];
  const sezione = scelta.closest('.categoria');
  if (sezione && sezione.classList.contains('collapsed')) {
    toggleCategoria(sezione.id.replace('categoria-', ''));
  }
  document.querySelectorAll('.variante.in-caccia').forEach(v => v.classList.remove('in-caccia'));
  scelta.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
  scelta.classList.add('in-caccia');
  setTimeout(() => scelta.classList.remove('in-caccia'), 4000);
  const nomeLat = scelta.closest('.lattina')?.querySelector('.lattina-testa h3')?.textContent || '';
  const nomeVar = scelta.querySelector('.variante-nome')?.textContent || '';
  mostraToast(`Prossima caccia: ${nomeLat} · ${nomeVar} 🎯`);
}

// BETA: lista dei desideri, le varianti che ti mancano pronte da mandare ad amici o negozi
async function condividiMancanti() {
  const righe = [];
  datiCollezione.forEach(c => {
    const voci = [];
    c.lattine.forEach(l => l.varianti.forEach(v => { if (!v.posseduta) voci.push(`- ${l.nome} · ${v.nome}`); }));
    if (voci.length) righe.push(`${c.nome}`, ...voci, '');
  });
  if (!righe.length) { mostraToast('Non ti manca niente: collezione completa! 🏆', 'festa'); return; }
  const testo = `Le Monster che mi mancano (SW Archive):\n\n${righe.join('\n')}`;
  try {
    if (navigator.share) { await navigator.share({ title: 'La mia lista dei desideri', text: testo }); return; }
    await navigator.clipboard.writeText(testo);
    mostraToast('Lista copiata: incollala dove vuoi 📋');
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    mostraToast('Non riesco a copiare la lista', 'errore');
  }
}

// ===== VALORE STIMATO (prezzi eBay, letti dalla cache del server) =====
const formatoEuro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });

async function caricaValore() {
  try {
    const risposta = await fetch(`${API_URL}/valore`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!risposta.ok) return;
    valoriCollezione = await risposta.json();
    aggiornaValore();
    // Ridisegna lo scaffale per mostrare i prezzi sotto le lattine
    if (datiCollezione.length) applicaFiltri();
  } catch (err) {
    console.error('Errore valore collezione:', err);
  }
}

function htmlChipValore(id) {
  const v = valoriCollezione && valoriCollezione.valori[id];
  if (!v || typeof v.valore !== 'number') return '';
  const titolo = v.fonte === 'manuale'
    ? 'Prezzo indicato dall\'admin. Tocca per vedere gli annunci eBay'
    : `Mediana di ${v.campioni} annunci eBay (da ${formatoEuro.format(v.minimo)} a ${formatoEuro.format(v.massimo)}). Tocca per vedere gli annunci`;
  return `<a class="chip-valore" href="${escapeHtml(urlSicuro(v.link))}" target="_blank" rel="noopener" title="${escapeHtml(titolo)}">≈ ${escapeHtml(formatoEuro.format(v.valore))}</a>`;
}

// Ricalcola il totale dalle lattine che hai adesso (anche subito dopo una spunta)
function aggiornaValore() {
  const box = document.getElementById('valore');
  if (!box || !valoriCollezione) return;

  if (!valoriCollezione.attivo) {
    // Solo l'admin vede l'avviso: agli altri non mostriamo nulla finché non è attivo
    if (ruolo === 'admin') {
      box.hidden = false;
      box.classList.add('valore-spento');
      document.getElementById('valoreTotale').textContent = 'In attesa delle chiavi eBay';
      document.getElementById('valoreNota').textContent = 'Visibile solo a te: appena aggiungi EBAY_CLIENT_ID e EBAY_CLIENT_SECRET su Render, i prezzi arrivano da soli.';
      document.getElementById('valoreDettagli').hidden = true;
    }
    return;
  }

  const possedute = [];
  datiCollezione.forEach(c => c.lattine.forEach(l => l.varianti.forEach(v => {
    if (v.posseduta) possedute.push({ ...v, lattina: l.nome });
  })));

  let totale = 0;
  const conPrezzo = [];
  possedute.forEach(v => {
    const info = valoriCollezione.valori[v._id];
    if (info && typeof info.valore === 'number') {
      totale += info.valore;
      conPrezzo.push({ ...v, valore: info.valore, link: info.link });
    }
  });

  box.hidden = false;
  box.classList.remove('valore-spento');
  document.getElementById('valoreDettagli').hidden = false;
  // Arrivati dalla scorciatoia "Valore collezione"
  if (location.hash === '#valore' && !box.dataset.mostrato) {
    box.dataset.mostrato = '1';
    document.getElementById('valoreDettagli').open = true;
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  if (!conPrezzo.length) {
    document.getElementById('valoreTotale').textContent = '—';
    document.getElementById('valoreNota').textContent = possedute.length
      ? 'Sto ancora raccogliendo i prezzi da eBay: ricontrolla tra poco.'
      : 'Spunta le lattine che hai per vedere quanto vale la tua collezione.';
    document.getElementById('valoreTop').innerHTML = '';
    return;
  }

  document.getElementById('valoreTotale').textContent = `≈ ${formatoEuro.format(totale)}`;
  const mancanti = possedute.length - conPrezzo.length;
  let nota = `${conPrezzo.length} lattine con prezzo`;
  if (mancanti > 0) nota += `, ${mancanti} senza (ancora nessun annuncio trovato)`;
  if (valoriCollezione.ultimoAggiornamento) {
    nota += ` · prezzi del ${new Date(valoriCollezione.ultimoAggiornamento).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}`;
  }
  document.getElementById('valoreNota').textContent = nota;

  const top = conPrezzo.sort((a, b) => b.valore - a.valore).slice(0, 5);
  document.getElementById('valoreTop').innerHTML = top.map(v => `
    <li><a href="${escapeHtml(urlSicuro(v.link))}" target="_blank" rel="noopener">
      <span>${escapeHtml(v.lattina)} · ${escapeHtml(v.nome)}</span>
      <strong>${escapeHtml(formatoEuro.format(v.valore))}</strong>
    </a></li>`).join('');
}
