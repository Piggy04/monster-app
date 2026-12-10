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
