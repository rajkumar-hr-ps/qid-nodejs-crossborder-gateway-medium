const ZERO_DECIMAL_CURRENCIES = ['JPY', 'KRW', 'VND'];

const EXCHANGE_RATES = {
  USD: 1.0,
  EUR: 0.85,
  GBP: 0.73,
  JPY: 110.0,
  CNY: 6.45,
  KRW: 1180.0,
  INR: 74.5,
  BRL: 5.25,
  CAD: 1.25,
  AUD: 1.35,
  CHF: 0.92,
  VND: 23000.0
};

function isValidCurrency(code) {
  return code in EXCHANGE_RATES;
}

function getRate(fromCurrency, toCurrency) {
  const fromRate = EXCHANGE_RATES[fromCurrency];
  const toRate = EXCHANGE_RATES[toCurrency];

  if (!fromRate || !toRate) {
    return null;
  }

  return toRate / fromRate;
}

function isZeroDecimal(currencyCode) {
  return ZERO_DECIMAL_CURRENCIES.includes(currencyCode);
}

function roundForCurrency(amount, currencyCode) {
  if (isZeroDecimal(currencyCode)) {
    return Math.round(amount);
  }
  return Math.round(amount * 100) / 100;
}

function convert(amount, fromCurrency, toCurrency) {
  if (fromCurrency === toCurrency) {
    return roundForCurrency(amount, toCurrency);
  }

  const rate = getRate(fromCurrency, toCurrency);
  if (rate === null) {
    throw new Error(`Cannot convert from ${fromCurrency} to ${toCurrency}`);
  }

  const rawAmount = amount * rate;
  return roundForCurrency(rawAmount, toCurrency);
}

function getSupportedCurrencies() {
  return Object.keys(EXCHANGE_RATES);
}

function getExchangeRates() {
  return { ...EXCHANGE_RATES };
}

module.exports = {
  isValidCurrency,
  getRate,
  isZeroDecimal,
  roundForCurrency,
  convert,
  getSupportedCurrencies,
  getExchangeRates,
  ZERO_DECIMAL_CURRENCIES,
  EXCHANGE_RATES
};
