const mongoose = require('mongoose');
const bcrypt = require('bcrypt');

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true
  },
  password: {
    type: String,
    required: true
  },
  // Usato per invalidare i token emessi prima di un cambio password
  passwordChangedAt: {
    type: Date,
    default: null
  },
  ruolo: {
    type: String,
    enum: ['user', 'beta', 'admin'],
    default: 'user'
  },
  avatar: {
  type: String,
  default: 'https://via.placeholder.com/128/4a4a4a/ffffff?text=👤'
},
  tema: {
    type: String,
    enum: ['light', 'dark', 'green', 'purple'],
    default: 'light'
  },

  lastSeen: {
    type: Date,
    default: Date.now
  },

  mostriPosseduti: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Lattina',
      default: []
    }
  ],

  variantiPossedute: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Variante',
      default: []
    }
  ],
  
  bevute: [{
    variante_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Variante',
      required: true
    },
    contatore: {
      type: Number,
      default: 0
    },
    ultima_bevuta: {
      type: Date,
      default: Date.now
    }
  }]

}, { timestamps: true });

userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  if (!this.isNew) this.passwordChangedAt = new Date();
  next();
});

userSchema.methods.verificaPassword = async function(password) {
  return await bcrypt.compare(password, this.password);
};

module.exports = mongoose.model('User', userSchema);
