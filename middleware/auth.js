const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Aggiorna lastSeen al massimo ogni 2 minuti per non scrivere nel DB a ogni richiesta
const INTERVALLO_LAST_SEEN = 2 * 60 * 1000;

// Verifica il token e ricarica l'utente dal DB: se è stato eliminato o
// il suo ruolo è cambiato, il token vecchio non dà più gli stessi permessi.
async function autentica(req, res) {
  const header = req.header('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    res.status(401).json({ errore: 'Accesso negato, token mancante' });
    return null;
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    res.status(401).json({ errore: 'Token non valido' });
    return null;
  }

  const user = await User.findById(decoded.id).select('username ruolo lastSeen passwordChangedAt');
  if (!user) {
    res.status(401).json({ errore: 'Utente non trovato' });
    return null;
  }

  // Token emesso prima dell'ultimo cambio password: non più valido
  if (user.passwordChangedAt && decoded.iat * 1000 < user.passwordChangedAt.getTime() - 1000) {
    res.status(401).json({ errore: 'Sessione scaduta, effettua di nuovo il login' });
    return null;
  }

  if (!user.lastSeen || Date.now() - user.lastSeen.getTime() > INTERVALLO_LAST_SEEN) {
    User.updateOne({ _id: user._id }, { lastSeen: new Date() }).catch(() => {});
  }

  req.user = { id: user._id.toString(), ruolo: user.ruolo, username: user.username };
  return req.user;
}

function richiediRuolo(ruoliAmmessi, messaggio) {
  return async function (req, res, next) {
    try {
      const user = await autentica(req, res);
      if (!user) return;

      if (ruoliAmmessi && !ruoliAmmessi.includes(user.ruolo)) {
        return res.status(403).json({ errore: messaggio });
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

const auth = richiediRuolo(null);
auth.richiediRuolo = richiediRuolo;

module.exports = auth;
