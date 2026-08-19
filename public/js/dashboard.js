const alertBox = document.getElementById('alert');
const payBtn = document.getElementById('payBtn');

function showAlert(message, type = 'error') {
  alertBox.textContent = message;
  alertBox.className = `alert alert-${type} show`;
}

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Pulls the logged-in user's current status and paints the dashboard.
async function loadDashboard() {
  try {
    const res = await fetch('/api/dashboard/me');
    if (res.status === 401) {
      window.location.href = '/login';
      return;
    }
    const data = await res.json();

    document.getElementById('userName').textContent = data.fullName;
    document.getElementById('phoneVal').textContent = data.phoneNumber;
    document.getElementById('endVal').textContent = formatDate(data.subscriptionEnd);
    document.getElementById('activeVal').textContent = data.isNumberActive ? 'Yes' : 'No';
    document.getElementById('daysRemaining').textContent = data.daysRemaining;

    const badge = document.getElementById('statusBadge');
    const statusText = document.getElementById('statusText');
    if (data.subscriptionStatus === 'active') {
      badge.className = 'badge badge-active';
      statusText.textContent = 'Active';
      payBtn.textContent = 'Renew early — Pay ₦200';
    } else {
      badge.className = `badge badge-${data.subscriptionStatus === 'expired' ? 'expired' : 'inactive'}`;
      statusText.textContent = data.subscriptionStatus === 'expired' ? 'Expired' : 'Not activated';
      payBtn.textContent = 'Pay ₦200 — activate';
    }
  } catch (err) {
    showAlert('Could not load your dashboard. Please refresh.');
  }
}

// Kicks off the Remita inline payment flow:
// 1. Ask our backend for an RRR + hash (never generate the hash in the browser)
// 2. Launch Remita's widget with those details
// 3. On success, tell our backend to verify with Remita's servers directly
async function startPayment() {
  payBtn.disabled = true;
  payBtn.textContent = 'Preparing payment...';

  try {
    const initRes = await fetch('/api/payment/initiate', { method: 'POST' });
    const initData = await initRes.json();
    if (!initRes.ok) throw new Error(initData.message || 'Could not start payment');

    payBtn.textContent = 'Pay ₦200 — activate';
    payBtn.disabled = false;

    RmPaymentEngine.init({
      key: initData.merchantId,
      customerId: initData.payerEmail,
      firstName: initData.payerName,
      email: initData.payerEmail,
      amount: initData.amount,
      narration: 'LightCall monthly subscription',
      transactionId: initData.orderId,
      extendedData: {
        customFields: [
          { name: 'rrr', value: initData.orderId },
        ],
      },
      onSuccess: async function (response) {
        showAlert('Payment received, confirming...', 'success');
        try {
          const verifyRes = await fetch('/api/payment/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rrr: response.RRR || response.rrr, orderId: initData.orderId }),
          });
          const verifyData = await verifyRes.json();
          if (verifyData.status === 'successful') {
            showAlert('Subscription activated! Refreshing...', 'success');
            setTimeout(() => window.location.reload(), 1200);
          } else {
            showAlert('Payment could not be confirmed. Contact support with your reference: ' + initData.orderId);
          }
        } catch {
          showAlert('Payment made, but confirmation failed. Contact support with reference: ' + initData.orderId);
        }
      },
      onError: function () {
        showAlert('Payment failed or was cancelled.');
      },
      onClose: function () {
        payBtn.disabled = false;
      },
    }).showPaymentWidget();
  } catch (err) {
    showAlert(err.message);
    payBtn.disabled = false;
    payBtn.textContent = 'Pay ₦200 — activate';
  }
}

payBtn.addEventListener('click', startPayment);

document.getElementById('logoutBtn').addEventListener('click', async (e) => {
  e.preventDefault();
  await fetch('/api/auth/logout', { method: 'POST' });
  window.location.href = '/login';
});

loadDashboard();
