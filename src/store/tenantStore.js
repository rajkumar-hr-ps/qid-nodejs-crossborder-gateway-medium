let tenants = {};

function seedDefaults() {
  const defaults = [
    {
      id: 'tenant-alpha',
      name: 'Alpha Corp',
      supportedCurrencies: ['USD', 'EUR', 'GBP', 'JPY'],
      localePreferences: ['en', 'ja'],
      createdAt: new Date().toISOString()
    },
    {
      id: 'tenant-beta',
      name: 'Beta Inc',
      supportedCurrencies: ['USD', 'EUR', 'KRW', 'CNY'],
      localePreferences: ['en', 'ko', 'zh'],
      createdAt: new Date().toISOString()
    },
    {
      id: 'tenant-gamma',
      name: 'Gamma GmbH',
      supportedCurrencies: ['EUR', 'CHF', 'GBP'],
      localePreferences: ['de', 'en', 'fr'],
      createdAt: new Date().toISOString()
    }
  ];

  for (const tenant of defaults) {
    tenants[tenant.id] = { ...tenant };
  }
}

function create(tenantData) {
  const tenant = {
    id: tenantData.id,
    name: tenantData.name,
    supportedCurrencies: tenantData.supportedCurrencies || ['USD', 'EUR'],
    localePreferences: tenantData.localePreferences || ['en'],
    createdAt: new Date().toISOString()
  };

  tenants[tenant.id] = tenant;
  return { ...tenant };
}

function findById(id) {
  const tenant = tenants[id];
  return tenant ? { ...tenant } : null;
}

function exists(id) {
  return id in tenants;
}

function findAll() {
  return Object.values(tenants).map(t => ({ ...t }));
}

function remove(id) {
  if (!tenants[id]) return false;
  delete tenants[id];
  return true;
}

function reset() {
  tenants = {};
  seedDefaults();
}

function count() {
  return Object.keys(tenants).length;
}

seedDefaults();

module.exports = {
  create,
  findById,
  exists,
  findAll,
  remove,
  reset,
  count
};
