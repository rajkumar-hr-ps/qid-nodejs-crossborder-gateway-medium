const { expect } = require('chai');
const request = require('supertest');
const app = require('../src/app');
const { resetAll, randomString, randomAmount, randomInt } = require('./helpers/testSetup');
const currencyService = require('../src/services/currencyService');
const paymentStore = require('../src/store/paymentStore');

describe('Cross-Border Payment Gateway', function () {
  beforeEach(function () {
    resetAll();
  });

  it('should deduplicate payments by idempotency key scoped to tenant without locale interference', async function () {
    const tenantId = 'tenant-alpha';
    const idempotencyKey = randomString('idem');
    const sourceAmount = randomAmount(10, 500);

    const paymentBody = {
      idempotencyKey,
      sourceCurrency: 'USD',
      targetCurrency: 'EUR',
      sourceAmount
    };

    // First call via /en locale
    const res1 = await request(app)
      .post('/en/payments')
      .set('x-tenant-id', tenantId)
      .send(paymentBody);

    expect(res1.status).to.equal(201);
    expect(res1.body.data).to.have.property('id');
    expect(res1.body.data.idempotencyKey).to.equal(idempotencyKey);
    const originalId = res1.body.data.id;
    const originalPayment = res1.body.data;

    // Second call via /ja locale with same tenant and idempotency key
    const res2 = await request(app)
      .post('/ja/payments')
      .set('x-tenant-id', tenantId)
      .send(paymentBody);

    // Should return 200 (duplicate), not 409 or 201
    expect(res2.status).to.equal(200);
    expect(res2.body.data).to.have.property('id');
    expect(res2.body.data.id).to.equal(originalId);
    expect(res2.body.data.sourceAmount).to.equal(originalPayment.sourceAmount);
    expect(res2.body.data.sourceCurrency).to.equal(originalPayment.sourceCurrency);
    expect(res2.body.data.targetCurrency).to.equal(originalPayment.targetCurrency);
    expect(res2.body.data.convertedAmount).to.equal(originalPayment.convertedAmount);
  });

  it('should correctly convert currency amounts with proper rounding for zero-decimal currencies', async function () {
    const tenantId = 'tenant-alpha';
    const amountUsdToJpy = randomAmount(50, 300);
    const amountUsdToEur = randomAmount(50, 300);

    // Dynamically calculate expected values using the same exchange rates
    const rates = currencyService.getExchangeRates();
    const jpyRate = rates['JPY'] / rates['USD'];
    const eurRate = rates['EUR'] / rates['USD'];

    const expectedJpy = Math.round(amountUsdToJpy * jpyRate);
    const expectedEur = Math.round(amountUsdToEur * eurRate * 100) / 100;

    // Create USD -> JPY payment
    const res1 = await request(app)
      .post('/en/payments')
      .set('x-tenant-id', tenantId)
      .send({
        idempotencyKey: randomString('jpy'),
        sourceCurrency: 'USD',
        targetCurrency: 'JPY',
        sourceAmount: amountUsdToJpy
      });

    expect(res1.status).to.equal(201);
    const jpyPayment = res1.body.data;

    // JPY is zero-decimal: convertedAmount should be a whole number
    expect(jpyPayment.convertedAmount % 1).to.equal(0);
    expect(jpyPayment.convertedAmount).to.equal(expectedJpy);

    // Create USD -> EUR payment
    const res2 = await request(app)
      .post('/en/payments')
      .set('x-tenant-id', tenantId)
      .send({
        idempotencyKey: randomString('eur'),
        sourceCurrency: 'USD',
        targetCurrency: 'EUR',
        sourceAmount: amountUsdToEur
      });

    expect(res2.status).to.equal(201);
    const eurPayment = res2.body.data;

    // EUR should be rounded to at most 2 decimal places
    const decimalPart = eurPayment.convertedAmount.toString().split('.');
    if (decimalPart.length > 1) {
      expect(decimalPart[1].length).to.be.at.most(2);
    }
    expect(eurPayment.convertedAmount).to.equal(expectedEur);
  });

  it('should reject retry on non-failed payments and allow retry only on failed payments', async function () {
    const tenantId = 'tenant-alpha';
    const sourceAmount = randomAmount(20, 200);

    // Create a payment (starts as 'pending')
    const createRes = await request(app)
      .post('/en/payments')
      .set('x-tenant-id', tenantId)
      .send({
        idempotencyKey: randomString('retry-test'),
        sourceCurrency: 'USD',
        targetCurrency: 'GBP',
        sourceAmount
      });

    expect(createRes.status).to.equal(201);
    const paymentId = createRes.body.data.id;
    expect(createRes.body.data.status).to.equal('pending');

    // Try to retry a 'pending' payment -> should get 409
    const retryPendingRes = await request(app)
      .post(`/en/payments/${paymentId}/retry`)
      .set('x-tenant-id', tenantId)
      .send();

    expect(retryPendingRes.status).to.equal(409);
    expect(retryPendingRes.body).to.have.property('error');
    expect(retryPendingRes.body.error).to.include('pending');

    // Manually set payment to 'failed' via store for testing
    paymentStore.update(paymentId, { status: 'failed' });

    // Retry the 'failed' payment -> should succeed with 200
    const retryFailedRes = await request(app)
      .post(`/en/payments/${paymentId}/retry`)
      .set('x-tenant-id', tenantId)
      .send();

    expect(retryFailedRes.status).to.equal(200);
    expect(retryFailedRes.body.data).to.have.property('status');
    expect(retryFailedRes.body.data.status).to.equal('pending');
    expect(retryFailedRes.body.data.id).to.equal(paymentId);
  });

  it('should isolate payment data between tenants and only return authenticated tenant payments', async function () {
    const tenantAId = 'tenant-alpha';
    const tenantBId = 'tenant-beta';

    // Create random number of payments for each tenant
    const countA = randomInt(2, 4);
    const countB = randomInt(2, 4);
    const tenantAIds = [];
    const tenantBIds = [];

    for (let i = 0; i < countA; i++) {
      const res = await request(app)
        .post('/en/payments')
        .set('x-tenant-id', tenantAId)
        .send({
          idempotencyKey: randomString(`a-${i}`),
          sourceCurrency: 'USD',
          targetCurrency: 'EUR',
          sourceAmount: randomAmount(10, 100)
        });
      expect(res.status).to.equal(201);
      tenantAIds.push(res.body.data.id);
    }

    for (let i = 0; i < countB; i++) {
      const res = await request(app)
        .post('/en/payments')
        .set('x-tenant-id', tenantBId)
        .send({
          idempotencyKey: randomString(`b-${i}`),
          sourceCurrency: 'USD',
          targetCurrency: 'KRW',
          sourceAmount: randomAmount(10, 100)
        });
      expect(res.status).to.equal(201);
      tenantBIds.push(res.body.data.id);
    }

    // List payments for tenant A
    const listA = await request(app)
      .get('/en/payments')
      .set('x-tenant-id', tenantAId);

    expect(listA.status).to.equal(200);
    expect(listA.body.data).to.have.lengthOf(countA);
    const returnedAIds = listA.body.data.map(p => p.id);
    for (const id of tenantAIds) {
      expect(returnedAIds).to.include(id);
    }
    // Ensure no tenant B IDs leak into tenant A's list
    for (const id of tenantBIds) {
      expect(returnedAIds).to.not.include(id);
    }

    // List payments for tenant B
    const listB = await request(app)
      .get('/en/payments')
      .set('x-tenant-id', tenantBId);

    expect(listB.status).to.equal(200);
    expect(listB.body.data).to.have.lengthOf(countB);
    const returnedBIds = listB.body.data.map(p => p.id);
    for (const id of tenantBIds) {
      expect(returnedBIds).to.include(id);
    }
    for (const id of tenantAIds) {
      expect(returnedBIds).to.not.include(id);
    }
  });

  it('should recalculate converted amount when retrying a failed payment', async function () {
    const tenantId = 'tenant-alpha';
    const sourceAmount = randomAmount(50, 500);

    // Create a payment
    const createRes = await request(app)
      .post('/en/payments')
      .set('x-tenant-id', tenantId)
      .send({
        idempotencyKey: randomString('recalc'),
        sourceCurrency: 'USD',
        targetCurrency: 'EUR',
        sourceAmount
      });

    expect(createRes.status).to.equal(201);
    const paymentId = createRes.body.data.id;

    // Set payment to 'failed' and tamper with convertedAmount to simulate stale data
    paymentStore.update(paymentId, {
      status: 'failed',
      convertedAmount: -9999.99
    });

    // Verify the tampered value is in place
    const tamperedPayment = paymentStore.findById(paymentId);
    expect(tamperedPayment.convertedAmount).to.equal(-9999.99);

    // Retry the payment
    const retryRes = await request(app)
      .post(`/en/payments/${paymentId}/retry`)
      .set('x-tenant-id', tenantId)
      .send();

    expect(retryRes.status).to.equal(200);
    expect(retryRes.body.data.status).to.equal('pending');

    // The convertedAmount should be freshly calculated, not -9999.99
    const rates = currencyService.getExchangeRates();
    const expectedConverted = Math.round(sourceAmount * (rates['EUR'] / rates['USD']) * 100) / 100;

    expect(retryRes.body.data.convertedAmount).to.not.equal(-9999.99);
    expect(retryRes.body.data.convertedAmount).to.equal(expectedConverted);
  });

  it('should return accurate payment summary with correct totals per source currency', async function () {
    const tenantId = 'tenant-gamma';

    // Generate random amounts for different source currencies
    const eurAmounts = [];
    const gbpAmounts = [];
    const chfAmounts = [];

    const eurCount = randomInt(2, 3);
    const gbpCount = randomInt(1, 2);
    const chfCount = randomInt(1, 2);

    for (let i = 0; i < eurCount; i++) {
      const amt = randomAmount(10, 200);
      eurAmounts.push(amt);
      const res = await request(app)
        .post('/en/payments')
        .set('x-tenant-id', tenantId)
        .send({
          idempotencyKey: randomString(`eur-sum-${i}`),
          sourceCurrency: 'EUR',
          targetCurrency: 'GBP',
          sourceAmount: amt
        });
      expect(res.status).to.equal(201);
    }

    for (let i = 0; i < gbpCount; i++) {
      const amt = randomAmount(10, 200);
      gbpAmounts.push(amt);
      const res = await request(app)
        .post('/en/payments')
        .set('x-tenant-id', tenantId)
        .send({
          idempotencyKey: randomString(`gbp-sum-${i}`),
          sourceCurrency: 'GBP',
          targetCurrency: 'EUR',
          sourceAmount: amt
        });
      expect(res.status).to.equal(201);
    }

    for (let i = 0; i < chfCount; i++) {
      const amt = randomAmount(10, 200);
      chfAmounts.push(amt);
      const res = await request(app)
        .post('/en/payments')
        .set('x-tenant-id', tenantId)
        .send({
          idempotencyKey: randomString(`chf-sum-${i}`),
          sourceCurrency: 'CHF',
          targetCurrency: 'EUR',
          sourceAmount: amt
        });
      expect(res.status).to.equal(201);
    }

    // Calculate expected totals dynamically
    const expectedEurTotal = Math.round(eurAmounts.reduce((s, a) => s + a, 0) * 100) / 100;
    const expectedGbpTotal = Math.round(gbpAmounts.reduce((s, a) => s + a, 0) * 100) / 100;
    const expectedChfTotal = Math.round(chfAmounts.reduce((s, a) => s + a, 0) * 100) / 100;

    // Get tenant summary
    const summaryRes = await request(app)
      .get(`/tenants/${tenantId}/summary`);

    expect(summaryRes.status).to.equal(200);
    const summary = summaryRes.body.data;

    expect(summary.tenantId).to.equal(tenantId);
    expect(summary.totalPayments).to.equal(eurCount + gbpCount + chfCount);

    // Verify totalsBySourceCurrency matches sourceAmount sums
    expect(summary.totalsBySourceCurrency).to.have.property('EUR');
    expect(summary.totalsBySourceCurrency.EUR).to.be.closeTo(expectedEurTotal, 0.01);

    expect(summary.totalsBySourceCurrency).to.have.property('GBP');
    expect(summary.totalsBySourceCurrency.GBP).to.be.closeTo(expectedGbpTotal, 0.01);

    expect(summary.totalsBySourceCurrency).to.have.property('CHF');
    expect(summary.totalsBySourceCurrency.CHF).to.be.closeTo(expectedChfTotal, 0.01);
  });
});
