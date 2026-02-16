const idempotencyService = require('./idempotencyService');
const currencyService = require('./currencyService');
const stateMachine = require('./stateMachine');
const paymentStore = require('../store/paymentStore');

function createPayment({ tenantId, idempotencyKey, sourceCurrency, targetCurrency, sourceAmount, locale }) {
  const existingPayment = idempotencyService.checkDuplicate(tenantId, idempotencyKey);
  if (existingPayment) {
    return { duplicate: true, payment: existingPayment };
  }

  if (!currencyService.isValidCurrency(sourceCurrency)) {
    return { error: `Unsupported source currency: ${sourceCurrency}` };
  }
  if (!currencyService.isValidCurrency(targetCurrency)) {
    return { error: `Unsupported target currency: ${targetCurrency}` };
  }

  const convertedAmount = currencyService.convert(sourceAmount, sourceCurrency, targetCurrency);

  const now = new Date().toISOString();
  const payment = paymentStore.create({
    tenantId,
    idempotencyKey,
    sourceCurrency,
    targetCurrency,
    sourceAmount,
    convertedAmount,
    status: 'pending',
    locale,
    createdAt: now,
    updatedAt: now
  });

  idempotencyService.register(tenantId, idempotencyKey, payment.id);

  return { payment };
}

function getPayment(id, tenantId) {
  const payment = paymentStore.findById(id);
  if (!payment || payment.tenantId !== tenantId) {
    return null;
  }
  return { ...payment };
}

function listPayments(tenantId, filters) {
  let payments = paymentStore.findByTenantId(tenantId);

  if (filters.currency) {
    payments = payments.filter(p =>
      p.sourceCurrency === filters.currency || p.targetCurrency === filters.currency
    );
  }

  if (filters.status) {
    payments = payments.filter(p => p.status === filters.status);
  }

  return payments.map(p => ({ ...p }));
}

function retryPayment(id, tenantId) {
  const payment = paymentStore.findById(id);

  if (!payment || payment.tenantId !== tenantId) {
    return { notFound: true };
  }

  if (!stateMachine.canRetry(payment.status)) {
    return { conflict: `Cannot retry payment in '${payment.status}' status. Only 'failed' payments can be retried.` };
  }

  const newConvertedAmount = currencyService.convert(
    payment.sourceAmount,
    payment.sourceCurrency,
    payment.targetCurrency
  );

  const now = new Date().toISOString();
  const updatedPayment = paymentStore.update(id, {
    status: 'pending',
    convertedAmount: newConvertedAmount,
    updatedAt: now
  });

  return { payment: { ...updatedPayment } };
}

module.exports = {
  createPayment,
  getPayment,
  listPayments,
  retryPayment
};
