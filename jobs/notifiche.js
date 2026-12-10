const cron = require('node-cron');
const { inviaNotifica } = require('../routes/notifiche');
const Bevuta = require('../models/Bevuta');
const Possesso = require('../models/Possesso');
const PushSubscription = require('../models/PushSubscription');

// Il server su Render gira in UTC: gli orari sono riferiti all'Italia
const FUSO = 'Europe/Rome';

// Solo gli utenti che hanno attivato le notifiche
async function utentiConNotifiche() {
  return PushSubscription.distinct('utente_id');
}

// Mezzanotte di oggi in Italia, come Date
function inizioGiornataItalia() {
  const ora = new Date();
  const italia = new Date(ora.toLocaleString('en-US', { timeZone: FUSO }));
  const differenza = ora.getTime() - italia.getTime();
  italia.setHours(0, 0, 0, 0);
  return new Date(italia.getTime() + differenza);
}

// ⏰ Promemoria bevuta giornaliera - ogni giorno alle 20:00
cron.schedule('0 20 * * *', async () => {
  console.log('🔔 Invio promemoria bevuta giornaliera...');

  try {
    const oggi = inizioGiornataItalia();

    for (const utenteId of await utentiConNotifiche()) {
      const bevutaOggi = await Bevuta.exists({ utenteId, data: { $gte: oggi } });

      if (!bevutaOggi) {
        await inviaNotifica(
          utenteId,
          '🥤 Hai bevuto una Monster oggi?',
          'Ricordati di registrare la tua Monster del giorno!',
          'promemoria_bevuta'
        );
      }
    }

    console.log('✅ Promemoria bevuta inviati');
  } catch (e) {
    console.error('Errore cron promemoria bevuta:', e);
  }
}, { timezone: FUSO });

// 📊 Promemoria collezione - ogni lunedì alle 19:00
cron.schedule('0 19 * * 1', async () => {
  console.log('🔔 Invio promemoria collezione...');

  try {
    for (const utenteId of await utentiConNotifiche()) {
      const count = await Possesso.countDocuments({ utente_id: utenteId, posseduta: true });

      await inviaNotifica(
        utenteId,
        '📦 Hai nuove Monster da aggiungere?',
        `Hai ${count} Monster nella collezione. Aggiorna la tua lista!`,
        'promemoria_collezione'
      );
    }

    console.log('✅ Promemoria collezione inviati');
  } catch (e) {
    console.error('Errore cron collezione:', e);
  }
}, { timezone: FUSO });

console.log('✅ Cron jobs notifiche attivati');
