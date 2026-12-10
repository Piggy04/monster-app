const mongoose = require('mongoose');

// Username: 3-20 caratteri, solo lettere, numeri, punto, trattino e underscore
const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,20}$/;
const EMAIL_REGEX = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;
const PASSWORD_MIN = 6;
const PASSWORD_MAX = 128;

function usernameValido(username) {
  return typeof username === 'string' && USERNAME_REGEX.test(username);
}

function emailValida(email) {
  return typeof email === 'string' && email.length <= 254 && EMAIL_REGEX.test(email);
}

function passwordValida(password) {
  return typeof password === 'string' && password.length >= PASSWORD_MIN && password.length <= PASSWORD_MAX;
}

function idValido(id) {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id) && /^[a-f0-9]{24}$/i.test(id);
}

// Solo URL http(s) o percorsi relativi del sito (niente javascript:, data:, ecc.)
function urlImmagineValido(url) {
  if (url === null || url === '') return true;
  if (typeof url !== 'string' || url.length > 2048) return false;
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

// Escape dei caratteri speciali per usare una stringa dentro una RegExp
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Email segnaposto unica per gli utenti registrati senza email
function emailSegnaposto() {
  return `${new mongoose.Types.ObjectId()}@noemail.invalid`;
}

module.exports = {
  PASSWORD_MIN,
  usernameValido,
  emailValida,
  passwordValida,
  idValido,
  urlImmagineValido,
  escapeRegex,
  emailSegnaposto
};
