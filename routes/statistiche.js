const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Possesso = require('../models/Possesso');
const Lattina = require('../models/Lattina');
const Variante = require('../models/Variante');
const { idValido } = require('../lib/validazione');
const { puoVedereUtente } = require('../lib/amicizie');

async function calcolaStatistiche(userId) {
  const possessi = await Possesso.find({ utente_id: userId, posseduta: true })
    .select('variante_id')
    .lean();

  // Una sola query per tutte le varianti possedute (invece di una per variante)
  const varianti = await Variante.find({ _id: { $in: possessi.map(p => p.variante_id) } })
    .select('lattina_id')
    .lean();

  const lattinePossedute = new Set(varianti.map(v => v.lattina_id.toString()));

  const [mostriTotali, variantiTotali] = await Promise.all([
    Lattina.countDocuments(),
    Variante.countDocuments()
  ]);

  const mostriPosseduti = lattinePossedute.size;

  return {
    mostriPosseduti,
    variantiPossedute: varianti.length,
    mostriTotali,
    variantiTotali,
    percentuale: mostriTotali > 0 ? Math.round((mostriPosseduti / mostriTotali) * 100) : 0
  };
}

// GET - Statistiche dell'utente loggato
router.get('/', auth, async (req, res) => {
  try {
    res.json(await calcolaStatistiche(req.user.id));
  } catch (errore) {
    console.error('Errore statistiche:', errore);
    res.status(500).json({ errore: 'Errore nel calcolo statistiche' });
  }
});

// GET - Statistiche di un altro utente (solo amici o admin)
router.get('/:userId', auth, async (req, res) => {
  try {
    const { userId } = req.params;

    if (!idValido(userId)) {
      return res.status(404).json({ errore: 'Utente non trovato' });
    }

    if (!(await puoVedereUtente(req.user, userId))) {
      return res.status(403).json({ errore: 'Puoi vedere solo le statistiche dei tuoi amici' });
    }

    res.json(await calcolaStatistiche(userId));
  } catch (errore) {
    console.error('Errore statistiche amico:', errore);
    res.status(500).json({ errore: 'Errore nel calcolo statistiche' });
  }
});

module.exports = router;
