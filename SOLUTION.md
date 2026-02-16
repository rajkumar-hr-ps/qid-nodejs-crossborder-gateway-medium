# Solution Guide — Cross-Border Payment Gateway

## Challenge Summary

| ID | Type | File | Test | Description |
|----|------|------|------|-------------|
| CHAL-001 | bug | src/services/idempotencyService.js | should deduplicate payments by idempotency key scoped to tenant without locale interference | Idempotency key composite includes locale, causing false duplicate collisions across locale endpoints |
| CHAL-002 | bug | src/services/currencyService.js | should correctly convert currency amounts with proper rounding for zero-decimal currencies | Currency conversion uses incorrect rounding for zero-decimal currencies (rounds to 2 decimals instead of 0) |
| CHAL-003 | bug | src/services/stateMachine.js | should reject retry on non-failed payments and allow retry only on failed payments | State machine allows retry transition from any non-settled status instead of only from "failed" |
| CHAL-004 | bug | src/store/paymentStore.js | should isolate payment data between tenants and only return authenticated tenant payments | Payment listing does not filter by tenant, leaking cross-tenant data |
| CHAL-005 | bug | src/services/paymentService.js | should recalculate converted amount when retrying a failed payment | Payment retry does not recalculate converted amount with current rates |
| CHAL-006 | bug | src/controllers/tenantController.js | should return accurate payment summary with correct totals per source currency | Tenant summary aggregates totalsBySourceCurrency using convertedAmount instead of sourceAmount |

## Detailed Fixes

### CHAL-001: Idempotency Key Locale Contamination
**File:** `src/services/idempotencyService.js`  
**Complexity:** Medium  
**Pattern:** Business Logic  

**Problem:**
The `generateCompositeKey` function includes the `locale` parameter in the composite key hash. This means the same tenant sending the same idempotency key via `/en/payments` and `/ja/payments` generates different composite keys, defeating deduplication across locale endpoints.

**Buggy Code:**
```javascript
function generateCompositeKey(tenantId, clientKey, locale) {
  return `${tenantId}::${locale}::${clientKey}`;
}
```

**Solution:**
```javascript
function generateCompositeKey(tenantId, clientKey) {
  return `${tenantId}::${clientKey}`;
}
```

**Why This Matters:**
Idempotency keys should be scoped to the tenant only. The locale is a routing parameter, not part of the payment identity. Removing locale from the composite key ensures that duplicate requests with the same tenant ID and client key are correctly identified as duplicates, regardless of which locale endpoint they hit.

**Tracing the Bug:**
The bug spans two files: `idempotencyService.js` accepts and uses locale in the key, and `paymentService.js` passes locale to both `checkDuplicate` and `register`. Candidates must trace the data flow across service boundaries and understand that locale should not be part of the deduplication key.

---

### CHAL-002: Zero-Decimal Currency Rounding
**File:** `src/services/currencyService.js`  
**Complexity:** Medium  
**Pattern:** Business Logic  

**Problem:**
The `roundForCurrency` function always rounds to 2 decimal places regardless of the currency code. It does not check if the target currency is a zero-decimal currency (JPY, KRW, VND) which should round to 0 decimal places. This produces fractional amounts like 14850.75 instead of 14851 for JPY.

**Buggy Code:**
```javascript
function roundForCurrency(amount, currencyCode) {
  return Math.round(amount * 100) / 100;
}
```

**Solution:**
```javascript
function roundForCurrency(amount, currencyCode) {
  if (ZERO_DECIMAL_CURRENCIES.includes(currencyCode)) {
    return Math.round(amount);
  }
  return Math.round(amount * 100) / 100;
}
```

**Why This Matters:**
Different currencies have different decimal precision requirements. Zero-decimal currencies like JPY don't use fractional units, so amounts must be rounded to whole numbers. The function signature accepts `currencyCode` but ignores it, and the `ZERO_DECIMAL_CURRENCIES` list is defined but never consulted.

**Tracing the Bug:**
The candidate must realize the function signature accepts `currencyCode` but never uses it, and connect it to the zero-decimal currency list that already exists in the codebase.

---

### CHAL-003: State Machine Allows Invalid Retry Transitions
**File:** `src/services/stateMachine.js`  
**Complexity:** Easy  
**Pattern:** Validation  

**Problem:**
The `canRetry` function uses the condition `(status !== 'settled')` instead of `(status === 'failed')`. This incorrectly allows retries on `pending` and `processing` payments, which should be rejected.

**Buggy Code:**
```javascript
function canRetry(currentStatus) {
  return currentStatus !== 'settled';
}
```

**Solution:**
```javascript
function canRetry(currentStatus) {
  return currentStatus === 'failed';
}
```

**Why This Matters:**
The business rule is clear: only failed payments should be retryable. Pending and processing payments are still in flight and should not be retried. The buggy condition is too permissive.

**Tracing the Bug:**
The bug is subtle because the condition seems reasonable (don't retry settled payments), but it's too permissive. The candidate must understand the business rule that only `'failed'` payments should be retryable, not all non-settled ones.

---

### CHAL-004: Missing Tenant Filtering in Payment Listing
**File:** `src/store/paymentStore.js`  
**Complexity:** Medium  
**Pattern:** Middleware  

**Problem:**
The `findByTenantId` method returns all payments from the store without filtering by the `tenantId` parameter. It ignores the tenantId argument entirely, breaking multi-tenant data isolation.

**Buggy Code:**
```javascript
function findByTenantId(tenantId) {
  return payments
    .map(p => ({ ...p }));
}
```

**Solution:**
```javascript
function findByTenantId(tenantId) {
  return payments
    .filter(p => p.tenantId === tenantId)
    .map(p => ({ ...p }));
}
```

**Why This Matters:**
In a multi-tenant system, data isolation is critical. The store layer must enforce tenant boundaries. Without filtering, any authenticated tenant can see all payments in the system, a serious security vulnerability.

**Tracing the Bug:**
The function accepts `tenantId` as a parameter but silently ignores it. The candidate must trace from the API layer down to the store to discover that the filtering step is missing, which is a common real-world data isolation bug.

---

### CHAL-005: Retry Does Not Recalculate Converted Amount
**File:** `src/services/paymentService.js`  
**Complexity:** Medium  
**Pattern:** Business Logic  

**Problem:**
The `retryPayment` function resets the payment status to `pending` and updates the timestamp, but does not recalculate the `convertedAmount` using the currency service. The stale converted amount from the original failed attempt persists.

**Buggy Code:**
```javascript
const now = new Date().toISOString();
const updatedPayment = paymentStore.update(id, {
  status: 'pending',
  updatedAt: now
});
```

**Solution:**
```javascript
const now = new Date().toISOString();
const convertedAmount = currencyService.convert(payment.sourceAmount, payment.sourceCurrency, payment.targetCurrency);
const updatedPayment = paymentStore.update(id, {
  status: 'pending',
  convertedAmount,
  updatedAt: now
});
```

**Why This Matters:**
Exchange rates change over time. When a payment is retried, the conversion rate may have changed since the original attempt. The converted amount should be recalculated to reflect current rates, ensuring the payment is processed with accurate currency conversion.

**Tracing the Bug:**
The retry function looks complete—it updates status and timestamp. The candidate must realize that `convertedAmount` should be recalculated on retry, which requires understanding the business domain and the role of the currency service.

---

### CHAL-006: Summary Aggregates Wrong Field for Currency Totals
**File:** `src/controllers/tenantController.js`  
**Complexity:** Medium  
**Pattern:** Business Logic  

**Problem:**
The summary aggregation logic sums `payment.convertedAmount` instead of `payment.sourceAmount` when building `totalsBySourceCurrency`. This produces incorrect totals because converted amounts are in the target currency, not the source currency.

**Buggy Code:**
```javascript
totalsBySourceCurrency[curr] += payment.convertedAmount;
```

**Solution:**
```javascript
totalsBySourceCurrency[curr] += payment.sourceAmount;
```

**Why This Matters:**
The field name `totalsBySourceCurrency` explicitly indicates that totals should be grouped and summed by source currency. The source amount is the amount in the source currency; the converted amount is in the target currency. Using converted amounts produces semantically incorrect totals.

**Tracing the Bug:**
The field name `totalsBySourceCurrency` implies source amounts, but the code sums `convertedAmount`. The candidate must understand the semantic difference between `sourceAmount` and `convertedAmount` and match it to the grouping key (`sourceCurrency`).

---

## Grading Criteria

| Criterion | Weight | Description |
|-----------|--------|-------------|
| Idempotency Fix | ~17% | Correctly removes locale from composite key generation; ensures deduplication works across locale endpoints |
| Currency Rounding Fix | ~17% | Properly handles zero-decimal currency rounding; checks currency code and applies correct precision |
| State Machine Fix | ~17% | Restricts retry to failed-only payments; rejects retry on pending and processing states |
| Tenant Isolation Fix | ~17% | Filters payments by authenticated tenant; prevents cross-tenant data leakage |
| Retry Reconversion Fix | ~16% | Recalculates converted amount on retry; uses currency service to get current rates |
| Summary Aggregation Fix | ~16% | Uses sourceAmount for currency totals; matches field semantics to grouping key |

## Evaluation Notes

- **Architecture Understanding:** Each fix requires tracing data flow across middleware → controller → service → store layers. Candidates should demonstrate ability to navigate the codebase and understand how components interact.

- **Business Domain Knowledge:** Several bugs (idempotency, currency rounding, retry reconversion, summary aggregation) require understanding payment processing concepts. Candidates should reason about why each field matters.

- **AI Assistant Usage:** The AI assistant available during the assessment can help candidates understand the architecture and navigate the codebase but should not reveal specific bug locations or provide fixes. Strong candidates will use the AI to:
  - Understand the overall architecture and data flow
  - Trace execution paths across files
  - Understand the purpose of each service and store
  - Form hypotheses about where bugs might be

- **Debugging Methodology:** Strong candidates will:
  1. Read the failing test to understand expected behavior
  2. Trace the code path from API endpoint through layers
  3. Identify the discrepancy between expected and actual behavior
  4. Locate the bug and understand why it occurs
  5. Implement the fix and verify it passes the test

- **Independence:** Each fix is independently verifiable via its corresponding test. Fixing one challenge does not affect any other test.

