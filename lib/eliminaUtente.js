const User = require('../models/User');
const Possesso = require('../models/Possesso');
const Amicizia = require('../models/Amicizia');
const Bevuta = require('../models/Bevuta');
const PushSubscription = require('../models/PushSubscription');
const Log = require('../models/Log');

// Elimina un utente e tutti i dati collegati (collezione, amicizie, bevute, notifiche, log)
async function eliminaUtenteEDati(userId) {
  await Promise.all([
    Possesso.deleteMany({ utente_id: userId }),
    Amicizia.deleteMany({ $or: [{ mittente_id: userId }, { destinatario_id: userId }] }),
    Bevuta.deleteMany({ utenteId: userId }),
    PushSubscription.deleteMany({ utente_id: userId }),
    Log.deleteMany({ utente_id: userId })
  ]);
  return User.findByIdAndDelete(userId);
}

module.exports = { eliminaUtenteEDati };
