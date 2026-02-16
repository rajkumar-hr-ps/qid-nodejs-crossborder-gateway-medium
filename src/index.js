const app = require('./app');

const PORT = process.env.PORT || 3000;

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Payment Gateway running on port ${PORT}`);
  });
}

module.exports = app;
