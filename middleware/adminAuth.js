const { richiediRuolo } = require('./auth');

module.exports = richiediRuolo(['admin'], 'Accesso negato: solo admin');
