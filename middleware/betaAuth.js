const { richiediRuolo } = require('./auth');

module.exports = richiediRuolo(['beta', 'admin'], 'Accesso riservato a Beta Tester e Admin');
