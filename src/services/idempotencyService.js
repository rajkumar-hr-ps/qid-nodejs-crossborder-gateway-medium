const paymentStore = require('../store/paymentStore');

let idempotencyMap = {};

function generateCompositeKey(tenantId, clientKey) {
  return `${tenantId}::${clientKey}`;
}

function checkDuplicate(tenantId, clientKey) {
  const compositeKey = generateCompositeKey(tenantId, clientKey);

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

function register(tenantId, clientKey, paymentId) {
  const compositeKey = generateCompositeKey(tenantId, clientKey);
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
