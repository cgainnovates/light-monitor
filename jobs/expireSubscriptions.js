const cron = require('node-cron');
const User = require('../models/User');

/**
 * Sweeps the database for subscriptions that have passed their
 * subscriptionEnd date and flips them to inactive.
 *
 * Why this matters: without it, a user's isNumberActive stays true
 * until they happen to log in again (refreshSubscriptionState only runs
 * on login/dashboard load). That's a real gap for this project - the
 * whole point is the GSM device trusts isNumberActive to decide whether
 * to let a call ring through, and a device doesn't "log in." It just
 * polls /api/device/active-numbers or checks a single number. If nobody
 * happens to open the dashboard, an expired user could stay "active" on
 * the device side indefinitely.
 *
 * This runs independently of any user visiting the site.
 */
async function expireStaleSubscriptions() {
  const now = new Date();

  const result = await User.updateMany(
    {
      isNumberActive: true,
      subscriptionEnd: { $lte: now },
    },
    {
      $set: { isNumberActive: false, subscriptionStatus: 'expired' },
    }
  );

  if (result.modifiedCount > 0) {
    console.log(`[subscription-expiry] Deactivated ${result.modifiedCount} expired number(s) at ${now.toISOString()}`);
  }
}

/**
 * Registers the cron schedule. Called once from server.js on startup.
 * Default: every 15 minutes. Tight enough that a device polling
 * active-numbers every few minutes stays accurate, loose enough not to
 * hammer the database on a free-tier Atlas cluster.
 *
 * Cron syntax reference: minute hour day month weekday
 * '*\/15 * * * *' = at minute 0, 15, 30, 45 of every hour
 */
function startSubscriptionExpiryJob() {
  cron.schedule('*/15 * * * *', () => {
    expireStaleSubscriptions().catch((err) => {
      console.error('[subscription-expiry] Job failed:', err.message);
    });
  });

  // Also run once immediately on startup, so a restart doesn't leave
  // stale-but-expired numbers active until the first scheduled tick.
  expireStaleSubscriptions().catch((err) => {
    console.error('[subscription-expiry] Initial run failed:', err.message);
  });

  console.log('[subscription-expiry] Job scheduled (every 15 minutes)');
}

module.exports = { startSubscriptionExpiryJob, expireStaleSubscriptions };
