const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Enter a valid email'],
    },
    // This is the field that matters most for the hardware side.
    // It's the number the Arduino/GSM module will check against its allow-list
    // to decide whether to let a call ring through or reject it.
    phoneNumber: {
      type: String,
      required: [true, 'Phone number is required'],
      unique: true,
      trim: true,
      // Basic Nigerian phone format validation (adjust if you support other formats)
      match: [/^(\+234|0)[789][01]\d{8}$/, 'Enter a valid Nigerian phone number'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: 6,
      select: false, // never return password by default on queries
    },
    // Subscription status - this is what actually controls whether the
    // phone number is "active" (allowed to ring through on the GSM device).
    subscriptionStatus: {
      type: String,
      enum: ['inactive', 'active', 'expired'],
      default: 'inactive',
    },
    subscriptionStart: {
      type: Date,
      default: null,
    },
    subscriptionEnd: {
      type: Date,
      default: null,
    },
    // Denormalized flag purely for the GSM device query.
    // The device (or the API layer standing in for it) just needs a fast
    // "is this number currently allowed" check - see routes/device.js
    isNumberActive: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// Hash password before saving - never store plaintext passwords
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Instance method to check a login password against the stored hash
userSchema.methods.matchPassword = async function (enteredPassword) {
  return bcrypt.compare(enteredPassword, this.password);
};

// Keeps isNumberActive and subscriptionStatus in sync in one place,
// so nothing else in the codebase has to duplicate this logic.
userSchema.methods.refreshSubscriptionState = function () {
  const now = new Date();
  if (this.subscriptionEnd && this.subscriptionEnd > now) {
    this.subscriptionStatus = 'active';
    this.isNumberActive = true;
  } else if (this.subscriptionEnd) {
    this.subscriptionStatus = 'expired';
    this.isNumberActive = false;
  }
  return this;
};

module.exports = mongoose.model('User', userSchema);
