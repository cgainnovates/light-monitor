const express = require('express');
const { protect } = require('../middleware/auth');
const User = require('../models/User');

const router = express.Router();

// GET /api/dashboard/me
// Returns the logged-in user's current status for the dashboard to render:
// subscription state, days remaining, phone number on the allow-list, etc.
router.get('/me', protect, async (req, res) => {
  const user = req.user;
  user.refreshSubscriptionState();
  await user.save();

  const daysRemaining = user.subscriptionEnd
    ? Math.max(0, Math.ceil((user.subscriptionEnd - new Date()) / (1000 * 60 * 60 * 24)))
    : 0;

  res.json({
    fullName: user.fullName,
    email: user.email,
    phoneNumber: user.phoneNumber,
    subscriptionStatus: user.subscriptionStatus,
    subscriptionEnd: user.subscriptionEnd,
    daysRemaining,
    isNumberActive: user.isNumberActive,
  });
});

module.exports = router;
