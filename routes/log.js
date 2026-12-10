const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const betaAuth = require('../middleware/betaAuth');
const adminAuth = require('../middleware/adminAuth');
const { idValido } = require('../lib/validazione');

// Converte il parametro "limite" in un numero tra 1 e max
function leggiLimite(valore, predefinito, max) {
  const n = parseInt(valore, 10);
  if (!Number.isFinite(n) || n < 1) return predefinito;
  return Math.min(n, max);
}
const Log = require('../models/Log');

// GET - Ultimi log dell'utente (SOLO BETA/ADMIN)
router.get('/', betaAuth, async (req, res) => {
  try {
    const limite = leggiLimite(req.query.limite, 50, 200);
    
    const log = await Log.find({ utente_id: req.user.id })
      .sort({ timestamp: -1 })
      .limit(limite);
    
    res.json(log);
  } catch (errore) {
    console.error('Errore caricamento log:', errore);
    res.status(500).json({ errore: 'Errore nel recupero log' });
  }
});

// POST - Crea nuovo log (interno, chiamato da altre route)
router.post('/crea', auth, async (req, res) => {
  try {
    const { azione, tipo, descrizione, dettagli } = req.body;

    if (typeof descrizione !== 'string' || descrizione.length > 300) {
      return res.status(400).json({ errore: 'Descrizione non valida' });
    }
    
    const log = new Log({
      utente_id: req.user.id,
      azione,
      tipo,
      descrizione,
      dettagli
    });
    
    await log.save();
    res.status(201).json(log);
  } catch (errore) {
    console.error('Errore creazione log:', errore);
    res.status(500).json({ errore: 'Errore nel salvataggio log' });
  }
});

// GET - Conta log non letti (SOLO BETA/ADMIN)
router.get('/non-letti', betaAuth, async (req, res) => {
  try {
    const ultimoAccesso = req.user.ultimoAccesso || new Date(0);
    
    const nonLetti = await Log.countDocuments({
      utente_id: req.user.id,
      timestamp: { $gt: ultimoAccesso }
    });
    
    res.json({ nonLetti });
  } catch (errore) {
    console.error('Errore conteggio log:', errore);
    res.status(500).json({ errore: 'Errore nel conteggio' });
  }
});


// GET - Log di tutti gli utenti (SOLO ADMIN)
router.get('/admin/tutti', adminAuth, async (req, res) => {
  try {
    const limite = leggiLimite(req.query.limite, 100, 500);
    const userId = req.query.userId; // Opzionale: filtra per utente specifico
    
    let query = {};
    if (userId) {
      if (!idValido(userId)) return res.json([]);
      query.utente_id = userId;
    }
    
    const log = await Log.find(query)
      .populate('utente_id', 'username email')
      .sort({ timestamp: -1 })
      .limit(limite);
    
    res.json(log);
  } catch (errore) {
    console.error('Errore caricamento log admin:', errore);
    res.status(500).json({ errore: 'Errore nel recupero log' });
  }
});

// GET - Statistiche log (SOLO ADMIN)
router.get('/admin/stats', adminAuth, async (req, res) => {
  try {
    const totale = await Log.countDocuments();
    
    const perTipo = await Log.aggregate([
      { $group: { _id: '$tipo', count: { $sum: 1 } } }
    ]);
    
    const perAzione = await Log.aggregate([
      { $group: { _id: '$azione', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);
    
    res.json({
      totale,
      perTipo,
      perAzione
    });
  } catch (errore) {
    console.error('Errore statistiche log:', errore);
    res.status(500).json({ errore: 'Errore nel recupero statistiche' });
  }
});


module.exports = router;
