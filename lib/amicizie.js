const Amicizia = require('../models/Amicizia');

// true se i due utenti hanno un'amicizia confermata
async function sonoAmici(idA, idB) {
  const amicizia = await Amicizia.exists({
    stato: 'confermata',
    $or: [
      { mittente_id: idA, destinatario_id: idB },
      { mittente_id: idB, destinatario_id: idA }
    ]
  });
  return !!amicizia;
}

// Un utente può vedere i dati di un altro se è sé stesso, un amico o un admin
async function puoVedereUtente(utente, altroId) {
  if (String(utente.id) === String(altroId)) return true;
  if (utente.ruolo === 'admin') return true;
  return sonoAmici(utente.id, altroId);
}

module.exports = { sonoAmici, puoVedereUtente };
