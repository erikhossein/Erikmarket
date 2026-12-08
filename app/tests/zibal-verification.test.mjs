import test from "node:test";
import assert from "node:assert/strict";
import {
  getZibalInquiryDecision,
  getZibalVerificationDecision,
} from "../src/lib/zibal-verification.mjs";

const orderNumber = "EM-123456-789";

test("settles only a first-time verified payment with matching rial amount and order id", () => {
  assert.equal(getZibalVerificationDecision({ result: 100, amount: 125000, orderId: orderNumber }, 125000, orderNumber), "SETTLE");
});

test("routes a verified amount mismatch to manual review instead of allowing a retry", () => {
  assert.equal(getZibalVerificationDecision({ result: 100, amount: 124000, orderId: orderNumber }, 125000, orderNumber), "REVIEW");
});

test("routes a verified order id mismatch to manual review", () => {
  assert.equal(getZibalVerificationDecision({ result: 100, amount: 125000, orderId: "OTHER-ORDER" }, 125000, orderNumber), "REVIEW");
});

test("routes a missing verified order id to manual review", () => {
  assert.equal(getZibalVerificationDecision({ result: 100, amount: 125000 }, 125000, orderNumber), "REVIEW");
});

test("routes an already-verified trackId to inquiry instead of settlement", () => {
  assert.equal(getZibalVerificationDecision({ result: 201 }, 125000, orderNumber), "REVIEW");
});

test("marks a payment failed only when Zibal explicitly reports it was not paid", () => {
  assert.equal(getZibalVerificationDecision({ result: 202 }, 125000, orderNumber), "FAILED");
});

test("keeps provider/configuration errors in manual review", () => {
  assert.equal(getZibalVerificationDecision({ result: 104 }, 125000, orderNumber), "REVIEW");
  assert.equal(getZibalVerificationDecision(null, 125000, orderNumber), "REVIEW");
});

test("does not settle when either rial amount is unsafe or invalid", () => {
  assert.equal(getZibalVerificationDecision({ result: 100, amount: 125000, orderId: orderNumber }, Number.MAX_SAFE_INTEGER + 1, orderNumber), "REVIEW");
  assert.equal(getZibalVerificationDecision({ result: 100, amount: Number.MAX_SAFE_INTEGER + 1, orderId: orderNumber }, 125000, orderNumber), "REVIEW");
  assert.equal(getZibalVerificationDecision({ result: 100, amount: 0, orderId: orderNumber }, 0, orderNumber), "REVIEW");
});

test("settles an already-verified payment only after inquiry confirms exact amount, order and paid status", () => {
  assert.equal(getZibalInquiryDecision({ result: 100, status: 1, amount: 125000, orderId: orderNumber }, 125000, orderNumber), "SETTLE");
});

test("keeps pending, unverified, refunded and reversed inquiry statuses out of settlement", () => {
  for (const status of [-2, -1, 2, 15, 16, 18, 99]) {
    assert.equal(getZibalInquiryDecision({ result: 100, status, amount: 125000, orderId: orderNumber }, 125000, orderNumber), "REVIEW");
  }
});

test("recognizes explicit unsuccessful inquiry payment statuses", () => {
  for (const status of [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]) {
    assert.equal(getZibalInquiryDecision({ result: 100, status, amount: 125000, orderId: orderNumber }, 125000, orderNumber), "FAILED");
  }
});

test("inquiry rejects mismatched order, amount, missing fields and non-success API result", () => {
  assert.equal(getZibalInquiryDecision({ result: 100, status: 1, amount: 125000, orderId: "OTHER" }, 125000, orderNumber), "REVIEW");
  assert.equal(getZibalInquiryDecision({ result: 100, status: 1, amount: 124000, orderId: orderNumber }, 125000, orderNumber), "REVIEW");
  assert.equal(getZibalInquiryDecision({ result: 100, status: 1, amount: 125000 }, 125000, orderNumber), "REVIEW");
  assert.equal(getZibalInquiryDecision({ result: 104, status: 1, amount: 125000, orderId: orderNumber }, 125000, orderNumber), "REVIEW");
  assert.equal(getZibalInquiryDecision(null, 125000, orderNumber), "REVIEW");
});
