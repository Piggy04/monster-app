// Prezzi eBay tramite l'API ufficiale (Browse API, annunci "Compralo Subito").
// Servono due variabili d'ambiente su Render: EBAY_CLIENT_ID e EBAY_CLIENT_SECRET.
// Facoltative: EBAY_MARKETPLACE (default EBAY_IT), EBAY_SANDBOX=1 per le chiavi di prova.

const MARKETPLACE = process.env.EBAY_MARKETPLACE || 'EBAY_IT';
const BASE = process.env.EBAY_SANDBOX === '1' ? 'https://api.sandbox.ebay.com' : 'https://api.ebay.com';
const SITO = {
  EBAY_IT: 'https://www.ebay.it', EBAY_DE: 'https://www.ebay.de', EBAY_FR: 'https://www.ebay.fr',
  EBAY_ES: 'https://www.ebay.es', EBAY_GB: 'https://www.ebay.co.uk', EBAY_US: 'https://www.ebay.com'
}[MARKETPLACE] || 'https://www.ebay.it';

// Parole che indicano lotti, confezioni multiple o oggetti che non sono una lattina
const ESCLUSI = /\b(lott[oi]|lots?|stock|bundle|pack|multipack|confezion[ei]|cass[ae]|casse|cartone|set|collezione completa|frigo|frigorifero|fridge|insegna|adesiv[oi]|sticker|magnet[ei]|calamit[ae]|felpa|maglietta|t-?shirt|cappell[oi]|hat|cap\b|portachiavi|keychain|tappo|lampada|lamp|poster|zaino|borraccia|bicchier[ei]|gadget|replica|miniatur[ae]|lego)\b/i;
// "6x", "x12", "24 lattine", "4 pz"... ma non "1 lattina"
const MULTIPLI = /(\b([2-9]|\d{2,})\s?x\b)|(\bx\s?([2-9]|\d{2,})\b)|(\b([2-9]|\d{2,})\s?(lattine|cans|pezzi|pz|stück|dosen)\b)/i;
const PAROLE_GENERICHE = new Set(['monster', 'energy', 'drink', 'lattina', 'can', 'the', 'and', 'con', 'del', 'della', 'edizione', 'edition']);

let tokenCache = null; // { valore, scade }

function configurato() {
  return Boolean(process.env.EBAY_CLIENT_ID && process.env.EBAY_CLIENT_SECRET);
}

async function ottieniToken() {
  if (tokenCache && tokenCache.scade > Date.now()) return tokenCache.valore;

  const credenziali = Buffer.from(`${process.env.EBAY_CLIENT_ID}:${process.env.EBAY_CLIENT_SECRET}`).toString('base64');
  const risposta = await fetch(`${BASE}/identity/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${credenziali}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({
      grant_type: 'client_credentials',
      scope: 'https://api.ebay.com/oauth/api_scope'
    }),
    signal: AbortSignal.timeout(15000)
  });

  if (!risposta.ok) {
    const testo = await risposta.text().catch(() => '');
    throw new Error(`Token eBay rifiutato (${risposta.status}): ${testo.slice(0, 200)}`);
  }
  const dati = await risposta.json();
  tokenCache = { valore: dati.access_token, scade: Date.now() + (dati.expires_in - 120) * 1000 };
  return tokenCache.valore;
}

// Testo di ricerca automatico: "Monster Energy <lattina> <variante>" senza parole doppie
function ricercaAutomatica(nomeLattina, nomeVariante) {
  const parole = [];
  const viste = new Set();
  for (const parola of `Monster Energy ${nomeLattina || ''} ${nomeVariante || ''}`.split(/\s+/)) {
    const chiave = parola.toLowerCase();
    if (!parola || viste.has(chiave)) continue;
    viste.add(chiave);
    parole.push(parola);
  }
  return parole.join(' ').slice(0, 150);
}

function paroleChiave(testo) {
  return String(testo || '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(p => p.length >= 3 && !PAROLE_GENERICHE.has(p));
}

function normalizza(testo) {
  return String(testo || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// Tiene solo gli annunci di una singola lattina che nomina davvero la variante
function annuncioValido(titolo, parole) {
  if (!titolo) return false;
  if (ESCLUSI.test(titolo) || MULTIPLI.test(titolo)) return false;
  const t = normalizza(titolo);
  if (!t.includes('monster')) return false;
  return parole.every(p => t.includes(p));
}

function quantile(ordinati, q) {
  const pos = (ordinati.length - 1) * q;
  const base = Math.floor(pos);
  const resto = pos - base;
  return ordinati[base + 1] !== undefined
    ? ordinati[base] + resto * (ordinati[base + 1] - ordinati[base])
    : ordinati[base];
}

const arrotonda = (n) => Math.round(n * 100) / 100;

// Toglie i prezzi anomali (regola di Tukey sull'intervallo interquartile)
// e calcola mediana e media dei prezzi rimasti
function statistiche(prezzi) {
  let valori = prezzi.filter(p => Number.isFinite(p) && p > 0).sort((a, b) => a - b);
  if (valori.length >= 4) {
    const q1 = quantile(valori, 0.25);
    const q3 = quantile(valori, 0.75);
    const iqr = q3 - q1;
    valori = valori.filter(p => p >= q1 - 1.5 * iqr && p <= q3 + 1.5 * iqr);
  }
  if (!valori.length) return null;
  const somma = valori.reduce((a, b) => a + b, 0);
  return {
    mediana: arrotonda(quantile(valori, 0.5)),
    media: arrotonda(somma / valori.length),
    minimo: arrotonda(valori[0]),
    massimo: arrotonda(valori[valori.length - 1]),
    campioni: valori.length
  };
}

// Interroga eBay e restituisce le statistiche di prezzo per una variante
async function stimaPrezzo({ ricerca, nomeVariante }) {
  const token = await ottieniToken();
  const parametri = new URLSearchParams({
    q: ricerca,
    limit: '100',
    filter: 'buyingOptions:{FIXED_PRICE},price:[0.5..2000],priceCurrency:EUR'
  });

  const risposta = await fetch(`${BASE}/buy/browse/v1/item_summary/search?${parametri}`, {
    headers: {
      'Authorization': `Bearer ${token}`,
      'X-EBAY-C-MARKETPLACE-ID': MARKETPLACE,
      'Accept-Language': 'it-IT'
    },
    signal: AbortSignal.timeout(20000)
  });

  if (risposta.status === 401) tokenCache = null;
  if (!risposta.ok) {
    const testo = await risposta.text().catch(() => '');
    throw new Error(`Ricerca eBay non riuscita (${risposta.status}): ${testo.slice(0, 200)}`);
  }

  const dati = await risposta.json();
  const annunci = dati.itemSummaries || [];
  // Le parole della variante devono comparire nel titolo (se la variante ha un nome generico, basta la ricerca)
  const parole = paroleChiave(nomeVariante).slice(0, 4);

  const prezzi = annunci
    .filter(a => a.price && a.price.currency === 'EUR')
    .filter(a => annuncioValido(a.title, parole))
    .map(a => parseFloat(a.price.value));

  return { trovati: annunci.length, ...(statistiche(prezzi) || { campioni: 0 }) };
}

// Link alla ricerca su eBay, per controllare a mano i prezzi
function linkRicerca(ricerca) {
  return `${SITO}/sch/i.html?_nkw=${encodeURIComponent(ricerca)}`;
}

module.exports = { configurato, stimaPrezzo, ricercaAutomatica, linkRicerca, statistiche, annuncioValido, paroleChiave, MARKETPLACE };
