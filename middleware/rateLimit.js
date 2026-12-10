// Rate limiter in memoria, senza dipendenze.
// Va bene per una singola istanza del server (come su Render free).
module.exports = function rateLimit({ finestraMs, max, messaggio }) {
  const tentativi = new Map();

  // Pulizia periodica delle voci scadute
  setInterval(() => {
    const ora = Date.now();
    for (const [chiave, voce] of tentativi) {
      if (voce.reset <= ora) tentativi.delete(chiave);
    }
  }, finestraMs).unref();

  return function (req, res, next) {
    const chiave = req.ip;
    const ora = Date.now();
    let voce = tentativi.get(chiave);

    if (!voce || voce.reset <= ora) {
      voce = { conteggio: 0, reset: ora + finestraMs };
      tentativi.set(chiave, voce);
    }

    voce.conteggio++;

    if (voce.conteggio > max) {
      res.set('Retry-After', Math.ceil((voce.reset - ora) / 1000));
      return res.status(429).json({ errore: messaggio || 'Troppi tentativi, riprova più tardi' });
    }

    next();
  };
};
