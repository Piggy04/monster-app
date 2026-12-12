const mongoose = require('mongoose');

// Prezzo stimato di una variante, calcolato dagli annunci eBay e tenuto in cache:
// il sito legge sempre da qui, eBay viene interrogato solo dal job in background.
const prezzoEbaySchema = new mongoose.Schema({
  variante_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Variante', required: true, unique: true },
  ricerca: { type: String, default: '' },
  mediana: { type: Number, default: null },
  media: { type: Number, default: null },
  minimo: { type: Number, default: null },
  massimo: { type: Number, default: null },
  campioni: { type: Number, default: 0 },   // annunci usati dopo i filtri
  trovati: { type: Number, default: 0 },    // annunci restituiti da eBay
  valuta: { type: String, default: 'EUR' },
  errore: { type: String, default: null },
  aggiornatoIl: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model('PrezzoEbay', prezzoEbaySchema);
