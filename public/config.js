const API_URL = 'https://monster-app-ocdj.onrender.com/api';

// Rende sicuro un testo da inserire in HTML (innerHTML, attributi)
function escapeHtml(valore) {
  return String(valore ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Rende sicuro un valore da passare come argomento in un onclick="fn(...)"
// Esempio: onclick="apri(${jsArg(nome)})"
function jsArg(valore) {
  return escapeHtml(JSON.stringify(String(valore ?? '')));
}

// Accetta solo URL di immagini http(s) o percorsi relativi del sito
function urlSicuro(url) {
  if (typeof url !== 'string' || !url) return '';
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  try {
    const u = new URL(url);
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '';
  } catch {
    return '';
  }
}

// "Oggi", "Ieri" o la data estesa, per raggruppare le attività per giorno
function etichettaGiorno(data) {
  const inizio = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((inizio(new Date()) - inizio(data)) / 86400000);
  if (diff === 0) return 'Oggi';
  if (diff === 1) return 'Ieri';
  const testo = data.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
  return testo.charAt(0).toUpperCase() + testo.slice(1);
}

// Costruisce una linea del tempo raggruppata per giorno
function htmlLineaDelTempo(voci, renderVoce) {
  let html = '';
  let ultimoGiorno = '';
  voci.forEach(voce => {
    const data = new Date(voce.timestamp);
    const giorno = etichettaGiorno(data);
    if (giorno !== ultimoGiorno) {
      html += `<h2 class="log-giorno">${escapeHtml(giorno)}</h2>`;
      ultimoGiorno = giorno;
    }
    html += renderVoce(voce, data.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }));
  });
  return html;
}
