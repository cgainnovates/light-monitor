const User = require('../models/User');

/**
 * GET /api/device/check-number/:phoneNumber
 *
 * THIS IS THE ENDPOINT YOUR ARDUINO/GSM PROJECT WILL EVENTUALLY CALL.
 * Kept intentionally simple and "static" for now per your request -
 * no real-time socket/webhook logic yet, just a plain HTTP GET the
 * GSM module (or a small script sitting between the SIM800L and this
 * server) can poll or call when it detects an incoming call.
 *
 * Flow this supports later:
 * 1. GSM module detects incoming call, reads caller ID
 * 2. Module (or a bridging script/ESP32 with SIM800L + WiFi) hits this endpoint
 * 3. This endpoint checks: is this number registered AND currently subscribed?
 * 4. Response tells the module whether to let the call ring or reject/hang up
 *
 * For now this just reads from MongoDB - swap in real-time push (see note below)
 * once the hardware side is ready.
 */
exports.checkNumberStatus = async (req, res) => {
  try {
    const { phoneNumber } = req.params;

    const user = await User.findOne({ phoneNumber });

    if (!user) {
      return res.json({ allowed: false, reason: 'Number not registered' });
    }

    user.refreshSubscriptionState();
    await user.save();

    return res.json({
      allowed: user.isNumberActive,
      reason: user.isNumberActive ? 'Subscription active' : 'Subscription inactive or expired',
      subscriptionEnd: user.subscriptionEnd,
    });
  } catch (err) {
    res.status(500).json({ allowed: false, reason: 'Server error', error: err.message });
  }
};

/**
 * GET /api/device/active-numbers
 *
 * Returns the full current allow-list. This is likely the more useful
 * endpoint long-term: rather than the GSM module querying per-call
 * (which adds latency to every ring), it can poll this periodically
 * (e.g. every few minutes) and keep a local allow-list in the module's
 * own memory/EEPROM for instant call accept/reject decisions.
 */
exports.getActiveNumbers = async (req, res) => {
  try {
    const now = new Date();
    const activeUsers = await User.find({
      subscriptionEnd: { $gt: now },
    }).select('phoneNumber subscriptionEnd -_id');

    res.json({ count: activeUsers.length, numbers: activeUsers });
  } catch (err) {
    res.status(500).json({ message: 'Server error', error: err.message });
  }
};
