const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const adminAuth = require('../middleware/adminAuth');
const Categoria = require('../models/Categoria');
const Lattina = require('../models/Lattina');
const Variante = require('../models/Variante');
const Possesso = require('../models/Possesso');
const Log = require('../models/Log');
const PrezzoEbay = require('../models/PrezzoEbay');
const { idValido, urlImmagineValido } = require('../lib/validazione');
const { puoVedereUtente } = require('../lib/amicizie');

function nomeValido(nome) {
  return typeof nome === 'string' && nome.trim().length > 0 && nome.length <= 100;
}

// Costruisce l'albero categorie → lattine → varianti con lo stato di possesso
// dell'utente, usando 4 query in tutto invece di una per ogni variante.
async function costruisciCollezione(userId, { conStato }) {
  const [categorie, lattine, varianti, possessi] = await Promise.all([
    Categoria.find().sort({ ordine: 1 }).lean(),
    Lattina.find().sort({ ordine: 1 }).lean(),
    Variante.find().sort({ ordine: 1 }).lean(),
    Possesso.find({ utente_id: userId }).lean()
  ]);

  const possessoPerVariante = new Map(possessi.map(p => [p.variante_id.toString(), p]));

  const variantiPerLattina = new Map();
  for (const variante of varianti) {
    const chiave = variante.lattina_id.toString();
    const possesso = possessoPerVariante.get(variante._id.toString());
    const voce = {
      _id: variante._id,
      nome: variante.nome,
      ordine: variante.ordine,
      immagine: variante.immagine,
      posseduta: possesso ? possesso.posseduta : false
    };
    if (conStato) voce.stato = possesso ? possesso.stato : 'vuota';
    if (!variantiPerLattina.has(chiave)) variantiPerLattina.set(chiave, []);
    variantiPerLattina.get(chiave).push(voce);
  }

  const lattinePerCategoria = new Map();
  for (const lattina of lattine) {
    const chiave = lattina.categoria_id.toString();
    if (!lattinePerCategoria.has(chiave)) lattinePerCategoria.set(chiave, []);
    lattinePerCategoria.get(chiave).push({
      _id: lattina._id,
      nome: lattina.nome,
      ordine: lattina.ordine,
      varianti: variantiPerLattina.get(lattina._id.toString()) || []
    });
  }

  return categorie.map(categoria => ({
    _id: categoria._id,
    nome: categoria.nome,
    ordine: categoria.ordine,
    lattine: lattinePerCategoria.get(categoria._id.toString()) || []
  }));
}

// Route normali (tutti gli utenti)
router.get('/completa', auth, async (req, res) => {
  try {
    res.json(await costruisciCollezione(req.user.id, { conStato: true }));
  } catch (errore) {
    console.error('Errore collezione completa:', errore);
    res.status(500).json({ errore: 'Errore nel recupero dati' });
  }
});

router.post('/possesso', auth, async (req, res) => {
  try {
    const { variante_id } = req.body;
    const posseduta = req.body.posseduta === true;

    if (!idValido(variante_id)) {
      return res.status(400).json({ errore: 'Variante non valida' });
    }

    // Recupera info variante per il log
    const variante = await Variante.findById(variante_id);
    if (!variante) {
      return res.status(404).json({ errore: 'Variante non trovata' });
    }
    const lattina = await Lattina.findById(variante.lattina_id);

    let possesso = await Possesso.findOne({
      utente_id: req.user.id,
      variante_id: variante_id
    });
    
    if (possesso) {
      possesso.posseduta = posseduta;
      await possesso.save();
    } else {
      possesso = new Possesso({
        utente_id: req.user.id,
        variante_id: variante_id,
        posseduta: posseduta
      });
      await possesso.save();
    }
    
    // SALVA IL LOG
    const azione = posseduta ? 'aggiunto' : 'rimosso';
    const descrizione = posseduta 
      ? `Aggiunta ${variante.nome} (${lattina ? lattina.nome : '?'}) alla collezione`
      : `Rimossa ${variante.nome} (${lattina ? lattina.nome : '?'}) dalla collezione`;
    
    await Log.create({
      utente_id: req.user.id,
      azione,
      tipo: 'variante',
      descrizione,
      dettagli: {
        variante_id: variante._id,
        variante_nome: variante.nome,
        lattina_nome: lattina ? lattina.nome : undefined
      }
    });
    
    res.json({ messaggio: 'Stato aggiornato', posseduta: possesso.posseduta });
  } catch (errore) {
    console.error('Errore possesso:', errore.message);
    res.status(500).json({ errore: 'Errore nell\'aggiornamento' });
  }
});


// ===== ROUTE ADMIN =====

// CATEGORIE
router.post('/categoria', adminAuth, async (req, res) => {
  try {
    const { nome, ordine } = req.body;
    if (!nomeValido(nome)) return res.status(400).json({ errore: 'Nome non valido' });
    const categoria = new Categoria({ nome, ordine });
    await categoria.save();
    res.status(201).json(categoria);
  } catch (errore) {
    res.status(500).json({ errore: 'Errore creazione categoria' });
  }
});

router.put('/categoria/:id', adminAuth, async (req, res) => {
  try {
    const { nome, ordine } = req.body;
    if (!nomeValido(nome)) return res.status(400).json({ errore: 'Nome non valido' });
    const categoria = await Categoria.findByIdAndUpdate(
      req.params.id,
      { nome, ordine },
      { returnDocument: 'after', runValidators: true }
    );
    if (!categoria) {
      return res.status(404).json({ errore: 'Categoria non trovata' });
    }
    res.json(categoria);
  } catch (errore) {
    res.status(500).json({ errore: 'Errore aggiornamento categoria' });
  }
});

router.delete('/categoria/:id', adminAuth, async (req, res) => {
  try {
    // Elimina anche tutte le lattine e varianti associate
    const lattine = await Lattina.find({ categoria_id: req.params.id }).select('_id');
    const lattineIds = lattine.map(l => l._id);
    const varianti = await Variante.find({ lattina_id: { $in: lattineIds } }).select('_id');
    await Possesso.deleteMany({ variante_id: { $in: varianti.map(v => v._id) } });
    await Variante.deleteMany({ lattina_id: { $in: lattineIds } });
    await Lattina.deleteMany({ categoria_id: req.params.id });
    await Categoria.findByIdAndDelete(req.params.id);
    res.json({ messaggio: 'Categoria eliminata' });
  } catch (errore) {
    res.status(500).json({ errore: 'Errore eliminazione categoria' });
  }
});

// LATTINE
router.post('/lattina', adminAuth, async (req, res) => {
  try {
    const { categoria_id, nome, ordine } = req.body;
    if (!nomeValido(nome)) return res.status(400).json({ errore: 'Nome non valido' });
    if (!idValido(categoria_id)) return res.status(400).json({ errore: 'Categoria non valida' });
    const lattina = new Lattina({ categoria_id, nome, ordine });
    await lattina.save();
    res.status(201).json(lattina);
  } catch (errore) {
    res.status(500).json({ errore: 'Errore creazione lattina' });
  }
});

router.put('/lattina/:id', adminAuth, async (req, res) => {
  try {
    const { nome, ordine, categoria_id } = req.body;
    if (!nomeValido(nome)) return res.status(400).json({ errore: 'Nome non valido' });
    if (categoria_id !== undefined && !idValido(categoria_id)) return res.status(400).json({ errore: 'Categoria non valida' });

    const update = { nome, ordine };
    if (categoria_id !== undefined) update.categoria_id = categoria_id;

    const lattina = await Lattina.findByIdAndUpdate(
      req.params.id,
      update,
      { returnDocument: 'after', runValidators: true }
    );

    if (!lattina) {
      return res.status(404).json({ errore: 'Lattina non trovata' });
    }

    res.json(lattina);
  } catch (errore) {
    console.error('Errore aggiornamento lattina:', errore);
    res.status(500).json({ errore: 'Errore aggiornamento lattina' });
  }
});

router.delete('/lattina/:id', adminAuth, async (req, res) => {
  try {
    // Elimina anche tutte le varianti associate e i relativi possessi
    const varianti = await Variante.find({ lattina_id: req.params.id }).select('_id');
    await Possesso.deleteMany({ variante_id: { $in: varianti.map(v => v._id) } });
    await Variante.deleteMany({ lattina_id: req.params.id });
    await Lattina.findByIdAndDelete(req.params.id);
    res.json({ messaggio: 'Lattina eliminata' });
  } catch (errore) {
    res.status(500).json({ errore: 'Errore eliminazione lattina' });
  }
});

// VARIANTI
router.post('/variante', adminAuth, async (req, res) => {
  try {
    const { lattina_id, nome, ordine, immagine } = req.body;
    if (!nomeValido(nome)) return res.status(400).json({ errore: 'Nome non valido' });
    if (!idValido(lattina_id)) return res.status(400).json({ errore: 'Lattina non valida' });
    if (immagine !== undefined && !urlImmagineValido(immagine)) {
      return res.status(400).json({ errore: 'URL immagine non valido (usa un link http/https)' });
    }
    const variante = new Variante({ lattina_id, nome, ordine, immagine });
    await variante.save();
    res.status(201).json(variante);
  } catch (errore) {
    res.status(500).json({ errore: 'Errore creazione variante' });
  }
});

// GET - Dettaglio di una variante (modulo di modifica dell'admin)
router.get('/variante/:id', adminAuth, async (req, res) => {
  try {
    if (!idValido(req.params.id)) return res.status(400).json({ errore: 'Variante non valida' });
    const variante = await Variante.findById(req.params.id).lean();
    if (!variante) return res.status(404).json({ errore: 'Variante non trovata' });
    res.json(variante);
  } catch (errore) {
    res.status(500).json({ errore: 'Errore recupero variante' });
  }
});

router.put('/variante/:id', adminAuth, async (req, res) => {
  try {
    const { nome, ordine, immagine, caffeina_mg, calorie_kcal, zuccheri_g, lattina_id, ricercaEbay, prezzoManuale } = req.body;
    
    // Il nome si può omettere (es. quando si salva solo l'immagine)
    if (nome !== undefined && !nomeValido(nome)) return res.status(400).json({ errore: 'Nome non valido' });
    if (ricercaEbay !== undefined && (typeof ricercaEbay !== 'string' || ricercaEbay.length > 150)) {
      return res.status(400).json({ errore: 'Ricerca eBay non valida (max 150 caratteri)' });
    }
    if (prezzoManuale !== undefined && prezzoManuale !== null &&
        !(typeof prezzoManuale === 'number' && Number.isFinite(prezzoManuale) && prezzoManuale >= 0 && prezzoManuale <= 100000)) {
      return res.status(400).json({ errore: 'Prezzo manuale non valido' });
    }
    if (immagine !== undefined && !urlImmagineValido(immagine)) {
      return res.status(400).json({ errore: 'URL immagine non valido (usa un link http/https)' });
    }
    if (lattina_id !== undefined && !idValido(lattina_id)) return res.status(400).json({ errore: 'Lattina non valida' });

    const aggiornamento = {};
    if (nome !== undefined) aggiornamento.nome = nome;
    if (ordine !== undefined) aggiornamento.ordine = ordine;
    if (ricercaEbay !== undefined) aggiornamento.ricercaEbay = ricercaEbay.trim();
    if (prezzoManuale !== undefined) aggiornamento.prezzoManuale = prezzoManuale;
    
    if (immagine !== undefined) aggiornamento.immagine = immagine;
    if (caffeina_mg !== undefined) aggiornamento.caffeina_mg = caffeina_mg;
    if (calorie_kcal !== undefined) aggiornamento.calorie_kcal = calorie_kcal;
    if (zuccheri_g !== undefined) aggiornamento.zuccheri_g = zuccheri_g;
    if (lattina_id !== undefined) aggiornamento.lattina_id = lattina_id;
    
    const variante = await Variante.findByIdAndUpdate(
      req.params.id,
      aggiornamento,
      { returnDocument: 'after', runValidators: true }
    );
    
    if (!variante) {
      return res.status(404).json({ errore: 'Variante non trovata' });
    }
    
    res.json(variante);
  } catch (errore) {
    console.error('Errore PUT variante:', errore);
    res.status(500).json({ errore: 'Errore aggiornamento variante' });
  }
});

router.delete('/variante/:id', adminAuth, async (req, res) => {
  try {
    await Possesso.deleteMany({ variante_id: req.params.id });
    await PrezzoEbay.deleteMany({ variante_id: req.params.id });
    await Variante.findByIdAndDelete(req.params.id);
    res.json({ messaggio: 'Variante eliminata' });
  } catch (errore) {
    res.status(500).json({ errore: 'Errore eliminazione variante' });
  }
});


// GET - Collezione di un altro utente (solo amici o admin)
router.get('/amico/:userId', auth, async (req, res) => {
  try {
    const { userId } = req.params;

    if (!idValido(userId)) {
      return res.status(404).json({ errore: 'Utente non trovato' });
    }

    if (!(await puoVedereUtente(req.user, userId))) {
      return res.status(403).json({ errore: 'Puoi vedere solo la collezione dei tuoi amici' });
    }

    res.json(await costruisciCollezione(userId, { conStato: false }));
  } catch (errore) {
    console.error('Errore collezione amico:', errore);
    res.status(500).json({ errore: 'Errore nel recupero dati' });
  }
});

// PUT - Aggiorna stato piena/vuota
router.put('/stato/:varianteId', auth, async (req, res) => {
  try {
    const { varianteId } = req.params;
    const { stato } = req.body;

    if (!idValido(varianteId)) {
      return res.status(404).json({ errore: 'Variante non trovata' });
    }
    
    if (!['piena', 'vuota'].includes(stato)) {
      return res.status(400).json({ errore: 'Stato non valido' });
    }
    
    let possesso = await Possesso.findOne({
      utente_id: req.user.id,
      variante_id: varianteId
    });
    
    if (!possesso) {
      return res.status(404).json({ errore: 'Possesso non trovato' });
    }
    
    const statoVecchio = possesso.stato;
    possesso.stato = stato;
    await possesso.save();
    
    // SALVA IL LOG
    const variante = await Variante.findById(varianteId);
    const lattina = variante ? await Lattina.findById(variante.lattina_id) : null;
    if (!variante) {
      return res.json({ messaggio: 'Stato aggiornato', stato: possesso.stato });
    }
    
    await Log.create({
      utente_id: req.user.id,
      azione: 'aggiornato',
      tipo: 'variante',
      descrizione: `Cambio stato ${variante.nome}: da ${statoVecchio} a ${stato}`,
      dettagli: {
        variante_id: variante._id,
        variante_nome: variante.nome,
        lattina_nome: lattina ? lattina.nome : undefined,
        stato: stato
      }
    });
    
    res.json({ messaggio: 'Stato aggiornato', stato: possesso.stato });
  } catch (errore) {
    console.error('Errore aggiornamento stato:', errore);
    res.status(500).json({ errore: 'Errore nel salvataggio' });
  }
});

// 🍺 Lista piatta delle varianti (per la ricerca nelle bevute)
router.get('/bevute-varianti', auth, async (req, res) => {
  try {
    const collezione = await costruisciCollezione(req.user.id, { conStato: false });
    const variantiFlat = [];
    for (const categoria of collezione) {
      for (const lattina of categoria.lattine) {
        for (const variante of lattina.varianti) {
          variantiFlat.push({
            _id: variante._id,
            nome: variante.nome,
            categoria: categoria.nome,
            lattina: lattina.nome
          });
        }
      }
    }
    res.json(variantiFlat);
  } catch (err) {
    console.error('Errore varianti bevute:', err);
    res.status(500).json([]);
  }
});

module.exports = router;
