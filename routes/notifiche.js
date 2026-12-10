const express = require('express');
const router = express.Router();
const webPush = require('web-push');
const auth = require('../middleware/auth');
const PushSubscription = require('../models/PushSubscription');

// Configura VAPID solo se tutte le chiavi esistono
let vapidConfigurato = false;
if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
  try {
    webPush.setVapidDetails(
      process.env.VAPID_EMAIL || 'mailto:noreply@monster-app.com',
      process.env.VAPID_PUBLIC_KEY,
      process.env.VAPID_PRIVATE_KEY
    );
    vapidConfigurato = true;
    console.log('✅ VAPID configurato correttamente');
  } catch (e) {
    console.error('❌ Errore configurazione VAPID:', e.message);
  }
} else {
  console.warn('⚠️ VAPID keys mancanti - notifiche push disabilitate');
}

const CHIAVI_PREFERENZE = ['amicizie', 'promemoria_bevuta', 'promemoria_collezione', 'milestone'];

// Associa il tipo di notifica alla preferenza che la controlla
const PREFERENZA_PER_TIPO = {
  amicizia: 'amicizie',
  promemoria_bevuta: 'promemoria_bevuta',
  promemoria_collezione: 'promemoria_collezione',
  milestone: 'milestone'
};

function subscriptionValida(body) {
  if (!body || typeof body.endpoint !== 'string' || !body.keys) return false;
  if (body.endpoint.length > 2048) return false;
  try {
    if (new URL(body.endpoint).protocol !== 'https:') return false;
  } catch {
    return false;
  }
  return typeof body.keys.p256dh === 'string' && typeof body.keys.auth === 'string' &&
    body.keys.p256dh.length <= 200 && body.keys.auth.length <= 100;
}

// GET - Chiave pubblica VAPID
router.get('/vapid-public-key', (req, res) => {
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY });
});

// POST - Salva subscription
router.post('/subscribe', auth, async (req, res) => {
  try {
    if (!subscriptionValida(req.body)) {
      return res.status(400).json({ errore: 'Subscription non valida' });
    }

    const { endpoint, keys } = req.body;

    // Un endpoint appartiene a un solo browser: se era di un altro utente
    // (es. logout/login sullo stesso dispositivo) lo riassegniamo.
    const esistente = await PushSubscription.findOne({ endpoint });
    if (esistente && esistente.utente_id.toString() === req.user.id) {
      return res.json({ messaggio: 'Già iscritto' });
    }
    if (esistente) {
      await esistente.deleteOne();
    }

    // Mantieni le preferenze già scelte dall'utente su altri dispositivi
    const altra = await PushSubscription.findOne({ utente_id: req.user.id });

    const sub = new PushSubscription({
      utente_id: req.user.id,
      endpoint,
      keys: { p256dh: keys.p256dh, auth: keys.auth },
      ...(altra ? { preferenze: altra.preferenze } : {})
    });

    await sub.save();

    res.json({ messaggio: 'Notifiche attivate!' });
  } catch (e) {
    console.error('Errore subscribe:', e);
    res.status(500).json({ errore: 'Errore attivazione notifiche' });
  }
});

// PUT - Aggiorna preferenze (su tutti i dispositivi dell'utente)
router.put('/preferenze', auth, async (req, res) => {
  try {
    const aggiornamento = {};
    for (const chiave of CHIAVI_PREFERENZE) {
      if (typeof req.body[chiave] === 'boolean') {
        aggiornamento[`preferenze.${chiave}`] = req.body[chiave];
      }
    }

    const risultato = await PushSubscription.updateMany({ utente_id: req.user.id }, { $set: aggiornamento });

    if (risultato.matchedCount === 0) {
      return res.status(404).json({ errore: 'Subscription non trovata' });
    }

    const sub = await PushSubscription.findOne({ utente_id: req.user.id });
    res.json({ messaggio: 'Preferenze aggiornate', preferenze: sub.preferenze });
  } catch (e) {
    console.error('Errore preferenze:', e);
    res.status(500).json({ errore: 'Errore aggiornamento preferenze' });
  }
});

// GET - Preferenze utente
router.get('/preferenze', auth, async (req, res) => {
  try {
    const sub = await PushSubscription.findOne({ utente_id: req.user.id });

    if (!sub) {
      return res.json({
        attive: false,
        preferenze: {
          amicizie: true,
          promemoria_bevuta: true,
          promemoria_collezione: true,
          milestone: true
        }
      });
    }

    res.json({
      attive: true,
      preferenze: sub.preferenze
    });
  } catch (e) {
    console.error('Errore lettura preferenze:', e);
    res.status(500).json({ errore: 'Errore lettura preferenze' });
  }
});

// Invia una notifica a tutti i dispositivi dell'utente (helper interno)
async function inviaNotifica(utenteId, titolo, corpo, tipo) {
  if (!vapidConfigurato) return false;

  const subs = await PushSubscription.find({ utente_id: utenteId });
  if (subs.length === 0) return false;

  const preferenza = PREFERENZA_PER_TIPO[tipo];
  if (preferenza && !subs[0].preferenze[preferenza]) return false;

  const payload = JSON.stringify({
    title: titolo,
    body: corpo,
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    data: { tipo }
  });

  let inviata = false;
  for (const sub of subs) {
    try {
      await webPush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload);
      inviata = true;
    } catch (e) {
      // Subscription scaduta o revocata: rimuovi solo quella
      if (e.statusCode === 404 || e.statusCode === 410) {
        await PushSubscription.deleteOne({ _id: sub._id });
      } else {
        console.error('Errore invio notifica:', e.statusCode || e.message);
      }
    }
  }

  return inviata;
}

module.exports = { router, inviaNotifica };
