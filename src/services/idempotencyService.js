const paymentStore = require('../store/paymentStore');

let idempotencyMap = {};

function generateCompositeKey(tenantId, clientKey, locale) {
  return `${tenantId}::${locale}::${clientKey}`;
}

function checkDuplicate(tenantId, clientKey, locale) {
  const compositeKey = generateCompositeKey(tenantId, clientKey, locale);

  if (idempotencyMap[compositeKey]) {
    const paymentId = idempotencyMap[compositeKey];
    const payment = paymentStore.findById(paymentId);
    if (payment) {
      return { ...payment };
    }
    delete idempotencyMap[compositeKey];
  }

  return null;
}

function register(tenantId, clientKey, paymentId, locale) {
  const compositeKey = generateCompositeKey(tenantId, clientKey, locale);
  idempotencyMap[compositeKey] = paymentId;
}

function hasKey(tenantId, clientKey) {
  const compositeKey = generateCompositeKey(tenantId, clientKey);
  return !!idempotencyMap[compositeKey];
}

function reset() {
  idempotencyMap = {};
}

module.exports = {
  generateCompositeKey,
  checkDuplicate,
  register,
  hasKey,
  reset
};
