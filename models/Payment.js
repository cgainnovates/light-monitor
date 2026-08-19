const mongoose = require('mongoose');

// Every payment attempt gets logged here, successful or not.
// This is your audit trail - if a user disputes a charge, or Remita's
// webhook fails to arrive, you can always re-verify against this record.
const paymentSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // RRR = Remita Retrieval Reference, issued by Remita per transaction.
    // This is the ID you use to verify payment status server-side.
    rrr: {
      type: String,
      required: true,
      unique: true,
    },
    orderId: {
      type: String,
      required: true,
      unique: true,
    },
    amount: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'successful', 'failed'],
      default: 'pending',
    },
    // Raw response from Remita's status-check API, kept for debugging/audit
    remitaResponse: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    subscriptionPeriodStart: Date,
    subscriptionPeriodEnd: Date,
  },
  { timestamps: true }
);

module.exports = mongoose.model('Payment', paymentSchema);
