const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Log = require('../models/Log');
const auth = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const { eliminaUtenteEDati } = require('../lib/eliminaUtente');
const {
  PASSWORD_MIN,
  usernameValido,
  emailValida,
  passwordValida,
  emailSegnaposto
} = require('../lib/validazione');

const ERRORE_USERNAME = 'Username non valido: 3-20 caratteri, solo lettere, numeri, punto, trattino e underscore';
const ERRORE_PASSWORD = `La password deve avere almeno ${PASSWORD_MIN} caratteri`;

// Max 10 tentativi di login ogni 15 minuti per IP
const limiteLogin = rateLimit({
  finestraMs: 15 * 60 * 1000,
  max: 10,
  messaggio: 'Troppi tentativi di accesso, riprova tra qualche minuto'
});

// Max 5 registrazioni all'ora per IP
const limiteRegistrazione = rateLimit({
  finestraMs: 60 * 60 * 1000,
  max: 5,
  messaggio: 'Troppe registrazioni da questo indirizzo, riprova più tardi'
});

// Max 10 tentativi di modifica dati sensibili ogni 15 minuti per IP
const limiteAccount = rateLimit({
  finestraMs: 15 * 60 * 1000,
  max: 10,
  messaggio: 'Troppi tentativi, riprova tra qualche minuto'
});

function creaToken(user) {
  return jwt.sign({ id: user._id, ruolo: user.ruolo }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

router.post('/register', limiteRegistrazione, async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!usernameValido(username)) {
      return res.status(400).json({ errore: ERRORE_USERNAME });
    }
    if (!passwordValida(password)) {
      return res.status(400).json({ errore: ERRORE_PASSWORD });
    }

    const esiste = await User.exists({ username });
    if (esiste) return res.status(400).json({ errore: 'Username già usato' });

    const user = new User({ username, email: emailSegnaposto(), password });
    await user.save();

    res.status(201).json({ token: creaToken(user), username: user.username, ruolo: user.ruolo, tema: user.tema });
  } catch (err) {
    console.error('Errore registrazione:', err);
    res.status(500).json({ errore: 'Errore registrazione' });
  }
});

router.post('/login', limiteLogin, async (req, res) => {
  try {
    const { username, password } = req.body;

    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ errore: 'Credenziali non valide' });
    }

    const user = await User.findOne({ username });
    if (!user) return res.status(400).json({ errore: 'Credenziali non valide' });

    const validPassword = await user.verificaPassword(password);
    if (!validPassword) return res.status(400).json({ errore: 'Credenziali non valide' });

    res.json({ token: creaToken(user), username: user.username, ruolo: user.ruolo, tema: user.tema });
  } catch (err) {
    console.error('Errore login:', err);
    res.status(500).json({ errore: 'Errore login' });
  }
});

// GET profilo utente + tema
router.get('/me', auth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    res.json({
      username: user.username,
      tema: user.tema
    });
  } catch (err) {
    console.error('Errore /me:', err);
    res.status(500).json({ errore: 'Errore' });
  }
});

// PUT cambio tema
router.put('/me/tema', auth, async (req, res) => {
  try {
    const { tema } = req.body;

    if (!['light', 'dark', 'green', 'purple'].includes(tema)) {
      return res.status(400).json({ errore: 'Tema non valido' });
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { tema },
      { returnDocument: 'after' }
    );

    res.json({ tema: user.tema });
  } catch (err) {
    console.error('Errore cambio tema:', err);
    res.status(500).json({ errore: 'Errore cambio tema' });
  }
});

// PUT - Cambia username
router.put('/cambia-username', auth, limiteAccount, async (req, res) => {
  try {
    const { username } = req.body;

    if (!usernameValido(username)) {
      return res.status(400).json({ errore: ERRORE_USERNAME });
    }

    const esiste = await User.exists({ username, _id: { $ne: req.user.id } });
    if (esiste) {
      return res.status(400).json({ errore: 'Username già in uso' });
    }

    const vecchioUsername = req.user.username;

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { username },
      { returnDocument: 'after' }
    ).select('-password');

    await Log.create({
      utente_id: req.user.id,
      azione: 'cambio_username',
      tipo: 'account',
      descrizione: `Hai cambiato username da "${vecchioUsername}" a "${username}"`
    });

    res.json(user);
  } catch (err) {
    console.error('Errore cambio username:', err);
    res.status(500).json({ errore: 'Errore nel cambio username' });
  }
});

// PUT - Cambia email
router.put('/cambia-email', auth, limiteAccount, async (req, res) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    if (!emailValida(email)) {
      return res.status(400).json({ errore: 'Email non valida' });
    }

    const esiste = await User.exists({ email, _id: { $ne: req.user.id } });
    if (esiste) {
      return res.status(400).json({ errore: 'Email già in uso' });
    }

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { email },
      { returnDocument: 'after' }
    ).select('-password');

    await Log.create({
      utente_id: req.user.id,
      azione: 'cambio_email',
      tipo: 'account',
      descrizione: 'Hai cambiato email'
    });

    res.json(user);
  } catch (err) {
    console.error('Errore cambio email:', err);
    res.status(500).json({ errore: 'Errore nel cambio email' });
  }
});

// PUT - Cambia password
router.put('/cambia-password', auth, limiteAccount, async (req, res) => {
  try {
    const { passwordVecchia, nuovaPassword } = req.body;

    if (typeof passwordVecchia !== 'string' || typeof nuovaPassword !== 'string' || !passwordVecchia || !nuovaPassword) {
      return res.status(400).json({ errore: 'Compila tutti i campi' });
    }

    if (!passwordValida(nuovaPassword)) {
      return res.status(400).json({ errore: ERRORE_PASSWORD });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ errore: 'Utente non trovato' });
    }

    const valida = await user.verificaPassword(passwordVecchia);
    if (!valida) {
      return res.status(401).json({ errore: 'Password attuale non corretta' });
    }

    // Il pre-save del modello fa l'hash e aggiorna passwordChangedAt,
    // quindi tutti i token emessi prima diventano non validi
    user.password = nuovaPassword;
    await user.save();

    await Log.create({
      utente_id: req.user.id,
      azione: 'cambio_password',
      tipo: 'account',
      descrizione: 'Hai cambiato la password'
    });

    // Nuovo token per la sessione corrente
    return res.status(200).json({ messaggio: 'Password aggiornata con successo', token: creaToken(user) });
  } catch (err) {
    console.error('Errore cambio password:', err);
    return res.status(500).json({ errore: 'Errore nel cambio password' });
  }
});

// DELETE - Elimina account (e tutti i dati collegati)
router.delete('/elimina-account', auth, async (req, res) => {
  try {
    await eliminaUtenteEDati(req.user.id);
    console.log(`Account eliminato: ${req.user.username} (${req.user.id})`);
    res.json({ messaggio: 'Account eliminato' });
  } catch (err) {
    console.error('Errore eliminazione account:', err);
    res.status(500).json({ errore: 'Errore nell\'eliminazione' });
  }
});

module.exports = router;
