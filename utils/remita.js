const crypto = require('crypto');
const axios = require('axios');

const {
  REMITA_MERCHANT_ID,
  REMITA_API_KEY,
  REMITA_SERVICE_TYPE_ID,
  REMITA_BASE_URL,
} = process.env;

/**
 * Generates the SHA512 hash Remita requires to initiate a transaction.
 * Formula (per Remita docs): hash( merchantId + serviceTypeId + orderId + amount + apiKey )
 * This proves to Remita that the request genuinely came from your backend,
 * since only you and Remita know the API key.
 */
function generateRRRHash({ orderId, amount }) {
  const rawString = `${REMITA_MERCHANT_ID}${REMITA_SERVICE_TYPE_ID}${orderId}${amount}${REMITA_API_KEY}`;
  return crypto.createHash('sha512').update(rawString).digest('hex');
}

/**
 * Generates the hash used when verifying a transaction status.
 * Formula: hash( rrr + apiKey + merchantId )
 */
function generateStatusHash(rrr) {
  const rawString = `${rrr}${REMITA_API_KEY}${REMITA_MERCHANT_ID}`;
  return crypto.createHash('sha512').update(rawString).digest('hex');
}

/**
 * Requests a Remita Retrieval Reference (RRR) for a new transaction.
 * This is the first step - you must get an RRR before showing the
 * payment widget on the frontend.
 */
async function initiateTransaction({ orderId, amount, payerName, payerEmail, payerPhone }) {
  const hash = generateRRRHash({ orderId, amount });

  const payload = {
    serviceTypeId: REMITA_SERVICE_TYPE_ID,
    amount,
    orderId,
    payerName,
    payerEmail,
    payerPhone,
    description: 'Monthly subscription - Light Monitor Service',
  };

  const authString = `remitaConsumerKey=${REMITA_MERCHANT_ID},remitaConsumerToken=${hash}`;

  const response = await axios.post(
    `${REMITA_BASE_URL}/exapp/api/v1/send/api/echannelsvc/merchant/api/paymentinit`,
    payload,
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: authString,
      },
    }
  );

  return response.data; // contains RRR on success
}

/**
 * Verifies a transaction's status by RRR. ALWAYS call this server-side
 * before marking a subscription active - never trust the frontend
 * "payment successful" callback alone, since it can be spoofed.
 */
async function verifyTransaction(rrr) {
  const hash = generateStatusHash(rrr);

  const response = await axios.get(
    `${REMITA_BASE_URL}/exapp/api/v1/send/api/echannelsvc/${REMITA_MERCHANT_ID}/${rrr}/${hash}/status.reg`,
    { headers: { 'Content-Type': 'application/json' } }
  );

  return response.data;
}

module.exports = { generateRRRHash, generateStatusHash, initiateTransaction, verifyTransaction };
