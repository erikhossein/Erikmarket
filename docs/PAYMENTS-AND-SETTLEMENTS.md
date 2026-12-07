# Payment and Settlement Architecture

## Decision

- Zibal is the selected online payment provider for Erikmarket.
- The production payment integration is intentionally deferred to the final payment phase.
- Until that phase is complete, the application must not claim that a customer payment has been collected or verified.
- The marketplace keeps its own internal accounting for seller balances and platform commission. A gateway payment and a seller payout are separate financial events.

## Secret handling

- The Zibal merchant key is read only from the `ZIBAL_MERCHANT` environment variable.
- Never commit a real merchant key, return it from an API, log it, or store it in `PaymentGateway.apiKey` / `PaymentGateway.merchantId`.
- The admin gateway API exposes only non-secret status and configuration metadata.
- The Zibal record uses code `ZIBAL`. Legacy credential columns are cleared when the record is selected.
- `app/.env.example` contains an empty placeholder only.

## Intended customer payment lifecycle

1. Recalculate cart prices, seller commissions, shipping, discounts, and final amount on the server.
2. Create an order and a pending payment record with a unique internal payment attempt/reference.
3. Request a payment session from Zibal using the server-side merchant key.
4. Redirect the customer to the payment URL returned by Zibal.
5. On the callback, validate the internal payment/order reference and verify the payment server-to-server with Zibal.
6. Mark a payment successful only after a successful verification response whose amount and reference match the internal record.
7. Make callback processing idempotent: duplicate callbacks or repeated verification must not create duplicate financial entries or fulfil the order twice.
8. Record gateway request/verification identifiers and safe diagnostic metadata; never persist secrets or trust the browser callback as proof of payment.

## Marketplace accounting

- Keep monetary amounts internally in one documented unit. Confirm Zibal's current API amount unit from its official documentation before implementing conversion.
- Snapshot each order item's commission rate and seller share at order creation; do not recalculate historical orders using the seller's current commission.
- Track gross order value, platform commission, seller payable balance, refunds, and payouts as distinct ledger entries.
- A seller payout is not the same thing as a customer payment. Do not mark a payout as paid merely because a customer paid the order.
- Seller settlement method, payout approvals, and any automated disbursement must be finalized separately. Do not assume the selected customer gateway supports marketplace split settlement.

## Current implementation boundary

- The admin panel can register Zibal as the selected provider and show whether `ZIBAL_MERCHANT` is configured.
- The admin panel explicitly reports that the technical payment connection is not yet implemented.
- No live payment request, redirect, callback, or verification is implemented by this configuration work.
- Before enabling real checkout, review the existing checkout stock reservation and cancellation/refund paths so pending or failed payments cannot permanently consume inventory.
- Before writing the adapter, verify the current Zibal API contract, request/verification endpoints, callback parameters, amount unit, timeout behavior, and error codes against Zibal's official documentation.

## Final-phase acceptance checklist

- [ ] Zibal merchant key configured as a secret environment variable
- [ ] Official API contract and amount unit verified
- [ ] Payment attempt model/reference and idempotency strategy implemented
- [ ] Request endpoint and redirect implemented
- [ ] Callback validation and server-side verification implemented
- [ ] Amount, order, and reference matching enforced
- [ ] Duplicate callbacks handled safely
- [ ] Failed, expired, cancelled, and successful payment paths tested
- [ ] Stock reservation release and order cancellation/refund behavior tested
- [ ] Admin transaction reconciliation and audit trail implemented
- [ ] Seller ledger and payout workflow reconciled independently of gateway payment
- [ ] Test-mode and production-mode end-to-end tests pass
