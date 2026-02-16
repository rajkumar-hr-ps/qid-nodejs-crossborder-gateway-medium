# Cross-Border Payment Gateway

Fix the bugs in a multi-tenant cross-border payment gateway that processes payments across 12 currencies with locale-aware routing, idempotency key deduplication, currency conversion, and payment state machine transitions.

## Context

You've inherited a multi-tenant AI-powered payment gateway that processes cross-border payments in multiple currencies. Tenants are reporting several issues:

- Payments intermittently fail with "duplicate idempotency key" errors even though each payment request uses a unique client-generated key. The system normalizes tenant-prefixed idempotency keys across locale-specific endpoints (e.g., `/en/payments`, `/ja/payments`), but the locale prefix is sometimes incorrectly included in the composite key hash, causing false collisions between tenants.
- Currency conversion amounts are incorrect — the rounding logic produces wrong results for certain currency pairs, particularly for zero-decimal currencies like JPY.
- The payment state machine allows invalid transitions, leading to double-charges when concurrent retry requests arrive.
- Tenant data isolation is broken in certain query paths, allowing one tenant's payments to leak into another tenant's results.
- Payment retry logic does not properly respect the state machine, allowing retries on payments that shouldn't be retried.
- Tenant payment summaries are computing incorrect totals.

Your task is to find and fix the 6 bugs causing the test failures. The application architecture is sound — the issues are logical errors in the existing code.

## Functionality Requirements

1. **Create Payment**: `POST /:locale/payments` creates a new cross-border payment with idempotency deduplication. If the same tenant submits the same idempotency key, the original payment should be returned (not a new one created). The idempotency key must be scoped to the tenant only — locale must NOT affect the composite key.
2. **Currency Conversion**: When creating a payment, the `convertedAmount` must be calculated using the correct exchange rate and rounding rules. Standard currencies round to 2 decimal places; zero-decimal currencies (JPY, KRW, VND) round to 0 decimal places (whole numbers).
3. **Payment State Machine**: Payments transition through `pending → processing → settled` (or `pending → processing → failed`). The retry endpoint `POST /:locale/payments/:id/retry` must only allow retries on payments in `failed` status, transitioning them back to `pending`. Retries on `settled` or `processing` payments must be rejected.
4. **Tenant Data Isolation**: `GET /:locale/payments` must return only payments belonging to the authenticated tenant. Payments from other tenants must never be visible.
5. **Payment Retry with Reconversion**: When a failed payment is retried, the converted amount must be recalculated using current exchange rates, and the payment status must reset to `pending`.
6. **Tenant Payment Summary**: `GET /tenants/:tenantId/summary` must return accurate totals per currency and correct status counts for all of the tenant's payments.

## Data Model

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| id | integer | yes | Auto-incrementing payment identifier |
| tenantId | string | yes | Tenant identifier for multi-tenant isolation |
| idempotencyKey | string | yes | Client-generated unique key for deduplication |
| sourceCurrency | string | yes | ISO 4217 source currency code (e.g., USD, EUR, JPY) |
| targetCurrency | string | yes | ISO 4217 target currency code for conversion |
| sourceAmount | number | yes | Payment amount in source currency |
| convertedAmount | number | no | Calculated amount in target currency after conversion |
| status | string | yes | Payment state: pending, processing, settled, failed |
| locale | string | no | Locale from the request path |
| createdAt | string | yes | ISO 8601 timestamp |
| updatedAt | string | yes | ISO 8601 timestamp |

## Examples

```
POST /en/payments
Headers: { "x-tenant-id": "tenant-abc" }
Body: {
  "idempotencyKey": "pay-key-001",
  "sourceCurrency": "USD",
  "targetCurrency": "EUR",
  "sourceAmount": 100.00
}

Response (201):
{
  "data": {
    "id": 1,
    "tenantId": "tenant-abc",
    "idempotencyKey": "pay-key-001",
    "sourceCurrency": "USD",
    "targetCurrency": "EUR",
    "sourceAmount": 100.00,
    "convertedAmount": 92.50,
    "status": "pending",
    "locale": "en",
    "createdAt": "2024-01-15T10:30:00.000Z",
    "updatedAt": "2024-01-15T10:30:00.000Z"
  }
}
```

```
POST /en/payments (same idempotency key, same tenant)
Headers: { "x-tenant-id": "tenant-abc" }
Body: {
  "idempotencyKey": "pay-key-001",
  "sourceCurrency": "USD",
  "targetCurrency": "EUR",
  "sourceAmount": 100.00
}

Response (200):
{
  "data": {
    "id": 1,
    "tenantId": "tenant-abc",
    "idempotencyKey": "pay-key-001",
    ...
  }
}
```

```
POST /ja/payments/:id/retry
Headers: { "x-tenant-id": "tenant-abc" }

Response (200):
{
  "data": {
    "id": 1,
    "status": "pending",
    "convertedAmount": 14850,
    ...
  }
}
```

```
GET /tenants/tenant-abc/summary

Response (200):
{
  "data": {
    "tenantId": "tenant-abc",
    "totalPayments": 5,
    "statusCounts": { "pending": 2, "processing": 1, "settled": 1, "failed": 1 },
    "totalsBySourceCurrency": { "USD": 500.00, "EUR": 200.00 }
  }
}
```

```
GET /en/payments/999
Headers: { "x-tenant-id": "tenant-abc" }

Response (404):
{ "error": "Payment not found" }
```

## Setup

```
npm install && npm test
```

## Notes

- Handle all edge cases covered in `tests/payment.test.js`
- All data is stored in-memory (no database) — data resets on restart
- Tenant authentication is simulated via the `x-tenant-id` header
- The application uses Express.js with CommonJS modules
- Currency exchange rates are defined in-memory — no external API calls
- Pay attention to how data flows between middleware, services, and controllers
