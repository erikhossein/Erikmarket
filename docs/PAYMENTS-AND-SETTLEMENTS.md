# Payment and Settlement Architecture

## Decision

- Zibal is the selected online payment provider for Eriksport.
- The application has a server-side Zibal request and verification integration, but live merchant credentials and end-to-end production acceptance testing are still outstanding.
- The marketplace keeps its own internal accounting for seller balances and platform commission. A gateway payment and a seller payout are separate financial events.

## Secret handling

- The Zibal merchant key is read only from the `ZIBAL_MERCHANT` environment variable.
- Never commit a real merchant key, return it from an API, log it, or store it in `PaymentGateway.apiKey` / `PaymentGateway.merchantId`.
- `app/.env.example` contains an empty placeholder only.
- The public callback base URL is read from `APP_URL`; production requires HTTPS.

## Current customer payment lifecycle

1. The authenticated request endpoint checks order ownership, order state, and existing successful/pending payment attempts.
2. Amounts are stored internally in Toman and converted to integer Rial for Zibal (multiply by 10); unsafe or non-positive amounts are rejected.
3. A pending payment attempt is claimed transactionally before calling Zibal. Existing attempts with a saved trackId are reused rather than creating another payment.
4. The customer is redirected to the Zibal start URL only after the returned trackId is saved.
5. The callback treats browser query parameters as untrusted and verifies the trackId server-to-server with Zibal.
6. A payment is settled only for verification result 100 with an exact, safe-integer Rial amount match. The payment and order transition are protected by a serializable database transaction and conditional updates.
7. A duplicate callback for a locally successful payment redirects to the success page without creating another payment transition.
8. Explicit verification result 202 is marked failed. Result 201 (already verified) triggers a separate server-side `/v1/inquiry`; settlement then requires inquiry result 100, payment status 1 (verified), exact safe-integer Rial amount, and exact orderId. Pending/unverified, refunded/reversed, mismatched, and ambiguous inquiry results stay in review.
9. A structured Zibal request rejection can be marked failed. A timeout, connection reset, or malformed/ambiguous request response leaves the attempt pending as `ZIBAL_REQUESTING` to prevent an accidental second charge.
10. The customer order page warns against retrying an uncertain request and disables cancellation while a Zibal attempt is active.

## Reconciliation limitations and operator procedure

- The admin reconciliation screen is implemented for stale attempts. It can server-side verify attempts that have a saved Zibal `trackId`, and it records the operator action in the admin audit log.
- There is not yet an automated inquiry worker. An attempt left as `PENDING` / `ZIBAL_REQUESTING` has no saved `trackId`; an operator must reconcile it against the Zibal merchant panel before changing its state.
- Never change an uncertain attempt to `FAILED` merely because the customer did not return to the site or the HTTP request timed out; the gateway may have created a trackId or collected funds.
- The admin reconciliation screen exposes a controlled `MARK_FAILED_MANUAL` action for `PENDING` / `ZIBAL_REQUESTING` attempts with no `trackId`, only after they are at least 10 minutes old. It requires `finance.manage`, operator evidence (10–500 characters), and explicit confirmation that the Zibal merchant panel shows no payment. The transition is conditional/transactional and writes an admin audit log. This action records a confirmed non-payment; it does not manually settle a payment as successful.
- For verification result 201, the callback and admin reconciliation route now call Zibal `/v1/inquiry` server-to-server. Only inquiry result 100 with status 1, exact amount, and exact orderId can settle. Do not infer success from 201 alone.
- For attempts with a saved trackId, use the admin reconciliation action: it records the operator, provider response, decision, reference, and timestamp in the admin audit log. For trackId-less attempts, first inspect the Zibal merchant panel and preserve the authoritative evidence. Only when the panel confirms that no payment was created or collected may an authorized finance operator use the admin action to mark the stale attempt failed. Never use this action when the outcome is uncertain.
- Do not retry or create another payment while the first attempt is unresolved.

## Marketplace accounting

- Keep monetary amounts internally in one documented unit (Toman in the current checkout/payment model); convert to Rial only at the Zibal boundary.
- Snapshot each order item's commission rate and seller share at order creation; do not recalculate historical orders using the seller's current commission.
- Track gross order value, platform commission, seller payable balance, refunds, and payouts as distinct ledger entries.
- A seller payout is not the same thing as a customer payment. Do not mark a payout as paid merely because a customer paid the order.
- Seller settlement method, payout approvals, and any automated disbursement must be finalized separately. Do not assume the selected customer gateway supports marketplace split settlement.

## Current implementation boundary

Implemented in code:
- Zibal request and verify HTTP client using `ZIBAL_MERCHANT`.
- Authenticated payment request endpoint with order ownership and pending-attempt checks.
- Callback verification, amount matching, conditional/serializable settlement, and duplicate-callback handling.
- Conservative handling for ambiguous gateway responses and inquiry-backed resolution of already-verified result 201.
- Unit tests for verification decisions.

Not yet accepted for live commerce:
- Live merchant credentials, provider-side domain/IP allowlisting, and a real end-to-end transaction.
- Automated inquiry worker for attempts with a saved trackId; operator-led reconciliation of `ZIBAL_REQUESTING` attempts without a trackId remains manual.
- Full production payment, cancellation, refund, and seller-ledger acceptance tests.

## Final-phase acceptance checklist

- [x] Server-side request endpoint and redirect
- [x] Callback server-side verification
- [x] Amount conversion and exact Rial comparison
- [x] Duplicate callback and concurrent settlement safeguards
- [x] Conservative handling of ambiguous request/verification outcomes
- [ ] Zibal merchant key configured as a secret environment variable
- [ ] Confirm current request, verify, and inquiry contract against Zibal's official documentation
- [x] Admin audit workflow for trackId-backed verification and controlled manual failure resolution of trackId-less attempts
- [ ] Automated inquiry worker for stale attempts (trackId-backed callback/admin inquiry is implemented)
- [ ] Test-mode and production-mode end-to-end transactions
- [ ] Validate domain/IP allowlisting with Zibal
- [ ] Test stock reservation, cancellation, expiry, and refund paths
- [ ] Reconcile seller ledger and payout workflow independently of customer gateway payment
