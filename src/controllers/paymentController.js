const paymentService = require('../services/paymentService');

const createPayment = (req, res) => {
  try {
    const { idempotencyKey, sourceCurrency, targetCurrency, sourceAmount } = req.body;

    if (!idempotencyKey || !sourceCurrency || !targetCurrency || sourceAmount === undefined || sourceAmount === null) {
      return res.status(400).json({
        error: 'Validation failed',
        errors: [
          !idempotencyKey && 'idempotencyKey is required',
          !sourceCurrency && 'sourceCurrency is required',
          !targetCurrency && 'targetCurrency is required',
          (sourceAmount === undefined || sourceAmount === null) && 'sourceAmount is required'
        ].filter(Boolean)
      });
    }

    if (typeof sourceAmount !== 'number' || sourceAmount <= 0) {
      return res.status(400).json({ error: 'sourceAmount must be a positive number' });
    }

    const result = paymentService.createPayment({
      tenantId: req.tenantId,
      idempotencyKey,
      sourceCurrency: sourceCurrency.toUpperCase(),
      targetCurrency: targetCurrency.toUpperCase(),
      sourceAmount,
      locale: req.locale
    });

    if (result.duplicate) {
      return res.status(200).json({ data: result.payment });
    }

    if (result.error) {
      return res.status(400).json({ error: result.error });
    }

    return res.status(201).json({ data: result.payment });
  } catch (err) {
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const getPayment = (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'Invalid payment ID' });
    }

    const payment = paymentService.getPayment(id, req.tenantId);
    if (!payment) {
      return res.status(404).json({ error: 'Resource not found' });
    }

    return res.status(200).json({ data: payment });
  } catch (err) {
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const listPayments = (req, res) => {
  try {
    const filters = {};
    if (req.query.currency) filters.currency = req.query.currency.toUpperCase();
    if (req.query.status) filters.status = req.query.status.toLowerCase();

    const payments = paymentService.listPayments(req.tenantId, filters);
    return res.status(200).json({ data: payments });
  } catch (err) {
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const retryPayment = (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'Invalid payment ID' });
    }

    const result = paymentService.retryPayment(id, req.tenantId);

    if (result.notFound) {
      return res.status(404).json({ error: 'Resource not found' });
    }

    if (result.conflict) {
      return res.status(409).json({ error: result.conflict });
    }

    if (result.error) {
      return res.status(400).json({ error: result.error });
    }

    return res.status(200).json({ data: result.payment });
  } catch (err) {
    return res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  createPayment,
  getPayment,
  listPayments,
  retryPayment
};
