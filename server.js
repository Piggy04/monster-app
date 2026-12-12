const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config();

// Senza queste variabili il server non può funzionare in modo sicuro
for (const variabile of ['MONGODB_URI', 'JWT_SECRET']) {
  if (!process.env[variabile]) {
    console.error(`✗ Variabile d'ambiente mancante: ${variabile}`);
    process.exit(1);
  }
}

// IMPORT ROUTES
const authRoutes = require('./routes/auth');
const collezioneRoutes = require('./routes/collezione');
const usersRoutes = require('./routes/users');
const statisticheRoutes = require('./routes/statistiche');
const amiciRoutes = require('./routes/amici');
const logRoutes = require('./routes/log');
const bevuteRoutes = require('./routes/bevute');
const valoreRoutes = require('./routes/valore');
const { router: notificheRoutes } = require('./routes/notifiche');
const Variante = require('./models/Variante');
const authMiddleware = require('./middleware/auth');

// CREA APP
const app = express();

// Render sta dietro un proxy: serve per avere l'IP reale del client (rate limit)
app.set('trust proxy', 1);
app.disable('x-powered-by');

// HEADER DI SICUREZZA DI BASE
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin'
  });
  next();
});

// MIDDLEWARE
app.use(cors({
  origin: ['https://monster-sw.netlify.app', 'http://localhost:3000'],
  credentials: true
}));

app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));
// Immagini caricate con la vecchia funzione di upload (non più usata)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// CONNETTI MONGODB
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✓ MongoDB connesso'))
  .catch(err => console.error('✗ Errore MongoDB:', err));

require('./jobs/notifiche'); // ← Attiva i cron jobs
require('./jobs/prezziEbay'); // ← Prezzi eBay in background (solo se ci sono le chiavi)

// 🍺 VARIANTI per bevute modal
app.get('/api/monster-varianti', authMiddleware, async (req, res) => {
  try {
    const varianti = await Variante.find()
      .populate('lattina_id', 'nome ordine')
      .sort({ ordine: 1 })
      .lean();

    res.json(varianti);
  } catch (err) {
    console.error('❌ ERRORE /api/monster-varianti:', err.message);
    res.status(500).json({ errore: 'Errore caricamento varianti' });
  }
});

// REGISTRA ROUTES
app.use('/api/auth', authRoutes);
app.use('/api/collezione', collezioneRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/statistiche', statisticheRoutes);
app.use('/api/amici', amiciRoutes);
app.use('/api/log', logRoutes);
app.use('/api/bevute', bevuteRoutes);
app.use('/api/valore', valoreRoutes);
app.use('/api/notifiche', notificheRoutes);

// ⏰ HEALTHCHECK - Ping per UptimeRobot (mantiene il server sveglio)
app.get('/api/ping', (req, res) => {
  res.json({
    ok: true,
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// Route API inesistente
app.use('/api', (req, res) => {
  res.status(404).json({ errore: 'Endpoint non trovato' });
});

// Gestione errori: risposta JSON senza dettagli interni
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ errore: 'JSON non valido' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ errore: 'Richiesta troppo grande' });
  }
  console.error('Errore non gestito:', err);
  res.status(500).json({ errore: 'Errore interno del server' });
});

// AVVIA SERVER
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`✓ Server attivo su porta ${PORT}`);
});
