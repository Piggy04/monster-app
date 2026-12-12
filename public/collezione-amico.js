let token = localStorage.getItem('token');

if (!token) {
  window.location.href = 'index.html';
}

document.addEventListener('DOMContentLoaded', () => {
  caricaTema(); // ← Usa theme.js
  mostraCollezioneAmico();
});

// LOGOUT
function logout() {
  localStorage.clear();
  window.location.href = 'index.html';
}

// TORNA AGLI AMICI
function tornaAmici() {
  window.location.href = 'amici.html';
}

// MOSTRA COLLEZIONE AMICO
async function mostraCollezioneAmico() {
  const params = new URLSearchParams(window.location.search);
  const amicoId = params.get('amico');
  const amicoUsername = params.get('username');

  if (!amicoId || !amicoUsername) {
    alert('Errore: ID amico non trovato');
    window.location.href = 'amici.html';
    return;
  }

  try {
    const [collezione, statistiche] = await Promise.all([
      fetch(`${API_URL}/collezione/amico/${encodeURIComponent(amicoId)}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      }).then(leggiRisposta),
      fetch(`${API_URL}/statistiche/${encodeURIComponent(amicoId)}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      }).then(leggiRisposta)
    ]);

    document.getElementById('nomeAmico').textContent = amicoUsername;
    mostraValoreAmico(amicoId);

    document.querySelectorAll('.stat-card-amico')[0].querySelector('.stat-value').textContent = statistiche.mostriPosseduti;
    document.querySelectorAll('.stat-card-amico')[1].querySelector('.stat-value').textContent = statistiche.variantiPossedute;
    document.querySelectorAll('.stat-card-amico')[2].querySelector('.stat-value').textContent = (statistiche.percentuale || 0) + '%';

    const container = document.getElementById('collezioneAmicoContainer');

    if (collezione.length === 0) {
      container.innerHTML = '<p class="no-results">Il catalogo è ancora vuoto.</p>';
      return;
    }

    // Le varianti che possiedi tu (dalla cache della tua collezione), per segnare
    // quelle che l'amico ha e a te mancano
    const mie = new Set();
    let hoCache = false;
    try {
      const cache = JSON.parse(localStorage.getItem('collezione-cache') || 'null');
      if (Array.isArray(cache)) {
        hoCache = true;
        cache.forEach(c => c.lattine.forEach(l => l.varianti.forEach(v => { if (v.posseduta) mie.add(v._id); })));
      }
    } catch (e) { /* cache illeggibile: niente confronto */ }

    // Stessi scaffali della tua collezione, ma in sola lettura
    container.innerHTML = collezione.map(categoria => {
      let possedute = 0;
      let totali = 0;

      const htmlLattine = categoria.lattine.map(lattina => {
        const nPossedute = lattina.varianti.filter(v => v.posseduta).length;
        possedute += nPossedute;
        totali += lattina.varianti.length;

        const htmlVarianti = lattina.varianti.map(variante => {
          const src = urlSicuro(variante.immagine);
          const img = src
            ? `<img src="${escapeHtml(src)}" alt="" class="variante-img" loading="lazy">`
            : '<div class="variante-img-placeholder" aria-hidden="true"></div>';
          const tiManca = hoCache && variante.posseduta && !mie.has(variante._id);
          return `
            <div class="variante ${variante.posseduta ? 'variante-posseduta' : ''} ${tiManca ? 'variante-ti-manca' : ''}">
              ${tiManca ? '<span class="badge-ti-manca">Ti manca</span>' : ''}
              <div class="variante-immagine">${img}</div>
              <div class="variante-nome">${escapeHtml(variante.nome)}</div>
              <div class="variante-stato-amico">${variante.posseduta ? 'Ce l\'ha' : 'Gli manca'}</div>
            </div>`;
        }).join('');

        return `
          <div class="lattina">
            <div class="lattina-testa">
              <h3>${escapeHtml(lattina.nome)}</h3>
              <span class="lattina-conteggio">${nPossedute}/${lattina.varianti.length}</span>
            </div>
            <div class="varianti-shelf-wrapper"><div class="varianti-shelf">${htmlVarianti}</div></div>
          </div>`;
      }).join('');

      return `
        <section class="categoria">
          <div class="categoria-header">
            <h2>${escapeHtml(categoria.nome)}</h2>
            <span class="categoria-count">${possedute} di ${totali}</span>
          </div>
          <div class="categoria-barra" aria-hidden="true"><span style="width:${totali ? Math.round(possedute / totali * 100) : 0}%"></span></div>
          <div class="categoria-content">${htmlLattine}</div>
        </section>`;
    }).join('');
  } catch (err) {
    console.error('Errore caricamento:', err);
    alert(err.message || 'Errore nel caricamento della collezione');
  }
}

// Restituisce il JSON della risposta o lancia un errore con il messaggio del server
async function leggiRisposta(res) {
  const dati = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(dati.errore || `Errore ${res.status}`);
  return dati;
}

// Valore stimato (prezzi eBay) della collezione dell'amico, se disponibile
async function mostraValoreAmico(amicoId) {
  try {
    const res = await fetch(`${API_URL}/valore/amico/${encodeURIComponent(amicoId)}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!res.ok) return;
    const v = await res.json();
    if (!v.attivo || !v.conPrezzo) return;
    const el = document.getElementById('valoreAmico');
    el.textContent = `Valore stimato: ≈ ${new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(v.totale)}`;
    el.hidden = false;
  } catch (e) { /* niente valore: pazienza */ }
}
