const crypto = require('crypto');
const User = require('../models/User');
const Payment = require('../models/Payment');
const { generateRRRHash, verifyTransaction } = require('../utils/remita');

const SUBSCRIPTION_AMOUNT = Number(process.env.SUBSCRIPTION_AMOUNT || 200);
const SUBSCRIPTION_DURATION_DAYS = Number(process.env.SUBSCRIPTION_DURATION_DAYS || 30);

// POST /api/payment/initiate
// Called from the dashboard when the user clicks "Pay ₦200 / Subscribe".
// Generates a unique orderId + hash, saves a 'pending' Payment record,
// and returns what the frontend needs to launch the Remita inline widget.
exports.initiatePayment = async (req, res) => {
  try {
    const user = req.user; // set by auth middleware
    const orderId = `LM-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

    const hash = generateRRRHash({ orderId, amount: SUBSCRIPTION_AMOUNT });

    const payment = await Payment.create({
      user: user._id,
      rrr: `PENDING-${orderId}`, // placeholder until Remita issues the real RRR
      orderId,
      amount: SUBSCRIPTION_AMOUNT,
      status: 'pending',
    });

    res.json({
      merchantId: process.env.REMITA_MERCHANT_ID,
      serviceTypeId: process.env.REMITA_SERVICE_TYPE_ID,
      orderId,
      amount: SUBSCRIPTION_AMOUNT,
      hash,
      payerName: user.fullName,
      payerEmail: user.email,
      payerPhone: user.phoneNumber,
      paymentId: payment._id,
    });
  } catch (err) {
    res.status(500).json({ message: 'Could not initiate payment', error: err.message });
  }
};

// POST /api/payment/verify
// Called after the Remita widget's onSuccess callback fires, OR by a webhook.
// This is the step that actually matters for security: we re-check with
// Remita's servers directly rather than trusting the browser callback,
// since a browser callback can be faked by anyone with dev tools.
exports.verifyPayment = async (req, res) => {
  const { rrr, orderId } = req.body;

  try {
    const payment = await Payment.findOne({ orderId });
    if (!payment) {
      return res.status(404).json({ message: 'Payment record not found' });
    }

    const remitaResult = await verifyTransaction(rrr);
    payment.remitaResponse = remitaResult;
    payment.rrr = rrr;

    // Remita returns status code '00' or '01' for successful/approved transactions
    // - always double check the exact code your Remita dashboard docs specify.
    const isSuccessful =
      remitaResult && (remitaResult.status === '00' || remitaResult.status === '01');

    if (isSuccessful) {
      payment.status = 'successful';

      const user = await User.findById(payment.user);
      const now = new Date();

      // Extend from the current subscriptionEnd if still active (renewal case),
      // otherwise start fresh from now.
      const startPoint =
        user.subscriptionEnd && user.subscriptionEnd > now ? user.subscriptionEnd : now;
      const newEnd = new Date(startPoint);
      newEnd.setDate(newEnd.getDate() + SUBSCRIPTION_DURATION_DAYS);

      user.subscriptionStart = user.subscriptionStart || now;
      user.subscriptionEnd = newEnd;
      user.refreshSubscriptionState();
      await user.save();

      payment.subscriptionPeriodStart = startPoint;
      payment.subscriptionPeriodEnd = newEnd;
    } else {
      payment.status = 'failed';
    }

    await payment.save();

    res.json({
      message: isSuccessful ? 'Payment verified, subscription activated' : 'Payment not successful',
      status: payment.status,
    });
  } catch (err) {
    res.status(500).json({ message: 'Verification failed', error: err.message });
  }
};

// GET /api/payment/history
exports.getPaymentHistory = async (req, res) => {
  const payments = await Payment.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json(payments);
};
