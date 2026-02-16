let payments = [];
let nextId = 1;

function create(paymentData) {
  const payment = {
    id: nextId++,
    tenantId: paymentData.tenantId,
    idempotencyKey: paymentData.idempotencyKey,
    sourceCurrency: paymentData.sourceCurrency,
    targetCurrency: paymentData.targetCurrency,
    sourceAmount: paymentData.sourceAmount,
    convertedAmount: paymentData.convertedAmount,
    status: paymentData.status || 'pending',
    locale: paymentData.locale || null,
    createdAt: paymentData.createdAt || new Date().toISOString(),
    updatedAt: paymentData.updatedAt || new Date().toISOString()
  };

  payments.push(payment);
  return { ...payment };
}

function findById(id) {
  const payment = payments.find(p => p.id === id);
  return payment ? { ...payment } : null;
}

function findByTenantId(tenantId) {
  return payments
    .filter(p => p.tenantId === tenantId)
    .map(p => ({ ...p }));
}

function findAll() {
  return payments.map(p => ({ ...p }));
}

function update(id, updates) {
  const index = payments.findIndex(p => p.id === id);
  if (index === -1) {
    return null;
  }

  payments[index] = {
    ...payments[index],
    ...updates,
    id: payments[index].id,
    tenantId: payments[index].tenantId
  };

  return { ...payments[index] };
}

function remove(id) {
  const index = payments.findIndex(p => p.id === id);
  if (index === -1) return false;
  payments.splice(index, 1);
  return true;
}

function reset() {
  payments = [];
  nextId = 1;
}

function count() {
  return payments.length;
}

module.exports = {
  create,
  findById,
  findByTenantId,
  findAll,
  update,
  remove,
  reset,
  count
};
