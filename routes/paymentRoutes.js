const express = require('express');
const { protect } = require('../middleware/auth');
const {
  initiatePayment,
  verifyPayment,
  getPaymentHistory,
} = require('../controllers/paymentController');

const router = express.Router();

// All payment routes require login - can't pay for a subscription
// that isn't tied to a logged-in account.
router.post('/initiate', protect, initiatePayment);
router.post('/verify', protect, verifyPayment);
router.get('/history', protect, getPaymentHistory);

module.exports = router;
