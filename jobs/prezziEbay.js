const cron = require('node-cron');
const Variante = require('../models/Variante');
const PrezzoEbay = require('../models/PrezzoEbay');
const ebay = require('../lib/ebay');

// Ogni prezzo resta valido per qualche giorno: eBay non viene interrogato a ogni visita
const GIORNI_VALIDITA = Number(process.env.EBAY_GIORNI_CACHE) || 7;
const MAX_PER_GIRO = Number(process.env.EBAY_MAX_PER_GIRO) || 300;
const PAUSA_MS = 1500;

const stato = {
  inCorso: false,
  ultimoAvvio: null,
  ultimaFine: null,
  aggiornate: 0,
  errori: 0,
  ultimoErrore: null
};

const pausa = (ms) => new Promise(r => setTimeout(r, ms));

// Aggiorna (o crea) il prezzo di una sola variante
async function aggiornaVariante(variante) {
  const lattina = variante.lattina_id && variante.lattina_id.nome ? variante.lattina_id : null;
  const ricerca = (variante.ricercaEbay || '').trim() || ebay.ricercaAutomatica(lattina?.nome, variante.nome);

  try {
    // Con una ricerca personalizzata l'admin ha già scelto le parole giuste:
    // non serve controllare che il titolo contenga il nome della variante
    const r = await ebay.stimaPrezzo({ ricerca, nomeVariante: variante.ricercaEbay ? '' : variante.nome });
    return PrezzoEbay.findOneAndUpdate(
      { variante_id: variante._id },
      {
        ricerca,
        mediana: r.mediana ?? null,
        media: r.media ?? null,
        minimo: r.minimo ?? null,
        massimo: r.massimo ?? null,
        campioni: r.campioni || 0,
        trovati: r.trovati || 0,
        errore: null,
        aggiornatoIl: new Date()
      },
      { upsert: true, returnDocument: 'after' }
    );
  } catch (err) {
    await PrezzoEbay.findOneAndUpdate(
      { variante_id: variante._id },
      { ricerca, errore: err.message.slice(0, 300), aggiornatoIl: new Date() },
      { upsert: true }
    );
    throw err;
  }
}

// Aggiorna le varianti senza prezzo o con il prezzo più vecchio, una alla volta
async function aggiornaPrezzi({ tutte = false } = {}) {
  if (!ebay.configurato() || stato.inCorso) return false;
  stato.inCorso = true;
  stato.ultimoAvvio = new Date();
  stato.aggiornate = 0;
  stato.errori = 0;

  try {
    const limite = new Date(Date.now() - GIORNI_VALIDITA * 86400000);
    const [varianti, prezzi] = await Promise.all([
      Variante.find().populate('lattina_id', 'nome').lean(),
      PrezzoEbay.find({}, 'variante_id aggiornatoIl ricerca').lean()
    ]);
    const prezzoPer = new Map(prezzi.map(p => [p.variante_id.toString(), p]));

    const daFare = varianti
      .filter(v => {
        if (tutte) return true;
        const p = prezzoPer.get(v._id.toString());
        if (!p || !p.aggiornatoIl || p.aggiornatoIl < limite) return true;
        // La ricerca è cambiata (nome modificato o ricerca personalizzata)
        const ricerca = (v.ricercaEbay || '').trim() || ebay.ricercaAutomatica(v.lattina_id?.nome, v.nome);
        return ricerca !== p.ricerca;
      })
      .sort((a, b) => {
        const ta = prezzoPer.get(a._id.toString())?.aggiornatoIl?.getTime() || 0;
        const tb = prezzoPer.get(b._id.toString())?.aggiornatoIl?.getTime() || 0;
        return ta - tb;
      })
      .slice(0, MAX_PER_GIRO);

    if (daFare.length) console.log(`💶 Prezzi eBay: aggiorno ${daFare.length} varianti`);

    for (const variante of daFare) {
      try {
        await aggiornaVariante(variante);
        stato.aggiornate++;
      } catch (err) {
        stato.errori++;
        stato.ultimoErrore = err.message.slice(0, 300);
        console.error('✗ Prezzo eBay:', variante.nome, err.message);
        // Credenziali sbagliate o limite raggiunto: inutile continuare
        if (/\((401|403|429)\)/.test(err.message)) break;
      }
      await pausa(PAUSA_MS);
    }
    if (daFare.length) console.log(`💶 Prezzi eBay: fatto (${stato.aggiornate} ok, ${stato.errori} errori)`);
  } catch (err) {
    stato.ultimoErrore = err.message;
    console.error('✗ Job prezzi eBay:', err);
  } finally {
    stato.inCorso = false;
    stato.ultimaFine = new Date();
  }
  return true;
}

// Ogni notte alle 4 (ora italiana) e un minuto dopo l'avvio del server
if (ebay.configurato()) {
  cron.schedule('0 4 * * *', () => aggiornaPrezzi(), { timezone: 'Europe/Rome' });
  setTimeout(() => aggiornaPrezzi(), 60 * 1000);
  console.log(`✓ Prezzi eBay attivi (${ebay.MARKETPLACE}, validità ${GIORNI_VALIDITA} giorni)`);
} else {
  console.log('ℹ Prezzi eBay non attivi: mancano EBAY_CLIENT_ID e EBAY_CLIENT_SECRET');
}

module.exports = { aggiornaPrezzi, aggiornaVariante, stato, GIORNI_VALIDITA };
