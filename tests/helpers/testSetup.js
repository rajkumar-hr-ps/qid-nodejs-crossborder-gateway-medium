const paymentStore = require('../../src/store/paymentStore');
const tenantStore = require('../../src/store/tenantStore');
const idempotencyService = require('../../src/services/idempotencyService');
const { v4: uuidv4 } = require('uuid');

function resetAll() {
  paymentStore.reset();
  tenantStore.reset();
  idempotencyService.reset();
}

function randomString(prefix) {
  return `${prefix}-${uuidv4().slice(0, 8)}`;
}

function randomAmount(min, max) {
  const val = min + Math.random() * (max - min);
  return Math.round(val * 100) / 100;
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

module.exports = {
  resetAll,
  randomString,
  randomAmount,
  randomInt
};
