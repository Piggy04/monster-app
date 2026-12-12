const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const adminAuth = require('../middleware/adminAuth');
const Variante = require('../models/Variante');
const Possesso = require('../models/Possesso');
const PrezzoEbay = require('../models/PrezzoEbay');
const ebay = require('../lib/ebay');
const job = require('../jobs/prezziEbay');
const { idValido } = require('../lib/validazione');
const { puoVedereUtente } = require('../lib/amicizie');

// Valore di ogni variante: il prezzo manuale dell'admin vince, poi la mediana eBay
async function valoriVarianti() {
  const [varianti, prezzi] = await Promise.all([
    Variante.find({}, 'nome lattina_id ricercaEbay prezzoManuale').populate('lattina_id', 'nome').lean(),
    PrezzoEbay.find().lean()
  ]);
  const prezzoPer = new Map(prezzi.map(p => [p.variante_id.toString(), p]));

  const valori = {};
  for (const v of varianti) {
    const id = v._id.toString();
    const p = prezzoPer.get(id);
    const ricerca = (v.ricercaEbay || '').trim() || ebay.ricercaAutomatica(v.lattina_id?.nome, v.nome);
    const voce = { link: ebay.linkRicerca(ricerca) };

    if (typeof v.prezzoManuale === 'number') {
      Object.assign(voce, { valore: v.prezzoManuale, fonte: 'manuale' });
    } else if (p && typeof p.mediana === 'number') {
      Object.assign(voce, {
        valore: p.mediana,
        media: p.media,
        minimo: p.minimo,
        massimo: p.massimo,
        campioni: p.campioni,
        fonte: 'ebay',
        aggiornatoIl: p.aggiornatoIl
      });
    }
    valori[id] = voce;
  }
  return valori;
}

async function riepilogo(userId) {
  const [valori, possessi] = await Promise.all([
    valoriVarianti(),
    Possesso.find({ utente_id: userId, posseduta: true }, 'variante_id').lean()
  ]);

  let totale = 0;
  let conPrezzo = 0;
  let ultimoAggiornamento = null;
  for (const p of possessi) {
    const v = valori[p.variante_id.toString()];
    if (!v || typeof v.valore !== 'number') continue;
    totale += v.valore;
    conPrezzo++;
    if (v.aggiornatoIl && (!ultimoAggiornamento || v.aggiornatoIl > ultimoAggiornamento)) {
      ultimoAggiornamento = v.aggiornatoIl;
    }
  }

  return {
    attivo: ebay.configurato() || Object.values(valori).some(v => v.fonte === 'manuale'),
    valuta: 'EUR',
    totale: Math.round(totale * 100) / 100,
    possedute: possessi.length,
    conPrezzo,
    ultimoAggiornamento,
    valori
  };
}

// GET - Valore stimato della mia collezione + valore di ogni variante (dalla cache)
router.get('/', auth, async (req, res) => {
  try {
    res.json(await riepilogo(req.user.id));
  } catch (err) {
    console.error('Errore valore collezione:', err);
    res.status(500).json({ errore: 'Errore nel calcolo del valore' });
  }
});

// GET - Valore della collezione di un amico
router.get('/amico/:userId', auth, async (req, res) => {
  try {
    if (!idValido(req.params.userId)) return res.status(400).json({ errore: 'Utente non valido' });
    if (!(await puoVedereUtente(req.user, req.params.userId))) {
      return res.status(403).json({ errore: 'Non puoi vedere questa collezione' });
    }
    res.json(await riepilogo(req.params.userId));
  } catch (err) {
    console.error('Errore valore collezione amico:', err);
    res.status(500).json({ errore: 'Errore nel calcolo del valore' });
  }
});

// GET - Stato del servizio prezzi (admin)
router.get('/stato', adminAuth, async (req, res) => {
  try {
    const [variantiTotali, conPrezzo, conErrore] = await Promise.all([
      Variante.countDocuments(),
      PrezzoEbay.countDocuments({ mediana: { $ne: null } }),
      PrezzoEbay.countDocuments({ errore: { $ne: null } })
    ]);
    res.json({
      configurato: ebay.configurato(),
      marketplace: ebay.MARKETPLACE,
      giorniValidita: job.GIORNI_VALIDITA,
      variantiTotali,
      conPrezzo,
      conErrore,
      job: job.stato
    });
  } catch (err) {
    res.status(500).json({ errore: 'Errore stato prezzi' });
  }
});

// POST - Aggiorna i prezzi adesso (admin). Con variante_id aggiorna solo quella e risponde col risultato.
router.post('/aggiorna', adminAuth, async (req, res) => {
  if (!ebay.configurato()) {
    return res.status(409).json({ errore: 'Mancano le chiavi eBay (EBAY_CLIENT_ID e EBAY_CLIENT_SECRET su Render)' });
  }
  try {
    const { variante_id, tutte } = req.body || {};
    if (variante_id !== undefined) {
      if (!idValido(variante_id)) return res.status(400).json({ errore: 'Variante non valida' });
      const variante = await Variante.findById(variante_id).populate('lattina_id', 'nome').lean();
      if (!variante) return res.status(404).json({ errore: 'Variante non trovata' });
      const prezzo = await job.aggiornaVariante(variante);
      return res.json({ prezzo, link: ebay.linkRicerca(prezzo.ricerca) });
    }
    if (job.stato.inCorso) return res.status(409).json({ errore: 'Aggiornamento già in corso' });
    job.aggiornaPrezzi({ tutte: tutte === true }); // in background
    res.status(202).json({ messaggio: 'Aggiornamento avviato' });
  } catch (err) {
    console.error('Errore aggiornamento prezzi:', err);
    res.status(502).json({ errore: err.message });
  }
});

module.exports = router;
