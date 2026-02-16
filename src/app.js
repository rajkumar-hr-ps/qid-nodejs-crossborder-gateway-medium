const express = require('express');
const cors = require('cors');
const localeNormalizer = require('./middleware/localeNormalizer');
const paymentRoutes = require('./routes/paymentRoutes');
const tenantRoutes = require('./routes/tenantRoutes');

const app = express();

app.use(cors());
app.use(express.json());

app.use('/tenants', tenantRoutes);

app.use('/:locale', localeNormalizer);
app.use('/:locale/payments', paymentRoutes);

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
