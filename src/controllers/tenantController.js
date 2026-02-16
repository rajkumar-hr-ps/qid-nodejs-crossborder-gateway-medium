const tenantStore = require('../store/tenantStore');
const paymentStore = require('../store/paymentStore');

const registerTenant = (req, res) => {
  try {
    const { id, name, supportedCurrencies, localePreferences } = req.body;

    if (!id || !name) {
      return res.status(400).json({
        error: 'Validation failed',
        errors: [
          !id && 'id is required',
          !name && 'name is required'
        ].filter(Boolean)
      });
    }

    if (tenantStore.exists(id)) {
      return res.status(409).json({ error: `Tenant with id '${id}' already exists` });
    }

    const tenant = tenantStore.create({
      id,
      name,
      supportedCurrencies: supportedCurrencies || ['USD', 'EUR'],
      localePreferences: localePreferences || ['en']
    });

    return res.status(201).json({ data: tenant });
  } catch (err) {
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const getTenantSummary = (req, res) => {
  try {
    const { tenantId } = req.params;

    if (!tenantStore.exists(tenantId)) {
      return res.status(404).json({ error: 'Resource not found' });
    }

    const payments = paymentStore.findByTenantId(tenantId);

    const statusCounts = { pending: 0, processing: 0, settled: 0, failed: 0 };
    const totalsBySourceCurrency = {};

    for (const payment of payments) {
      statusCounts[payment.status] = (statusCounts[payment.status] || 0) + 1;

      const curr = payment.sourceCurrency;
      if (!totalsBySourceCurrency[curr]) {
        totalsBySourceCurrency[curr] = 0;
      }
      totalsBySourceCurrency[curr] += payment.convertedAmount;
    }

    const roundedTotals = {};
    for (const [curr, total] of Object.entries(totalsBySourceCurrency)) {
      roundedTotals[curr] = Math.round(total * 100) / 100;
    }

    return res.status(200).json({
      data: {
        tenantId,
        totalPayments: payments.length,
        statusCounts,
        totalsBySourceCurrency: roundedTotals
      }
    });
  } catch (err) {
    return res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  registerTenant,
  getTenantSummary
};
