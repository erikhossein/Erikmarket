import test from "node:test";
import assert from "node:assert/strict";
import {
  getTorobPaySettlementDecision,
  getTorobPayVerificationDecision,
} from "../src/lib/torobpay-verification.mjs";

const orderNumber = "EM-123456-789";

test("accepts only a successful TorobPay verification with matching order and amount", () => {
  assert.equal(getTorobPayVerificationDecision({
    successful: true,
    response: { transactionId: orderNumber, amount: 1250000 },
  }, 1250000, orderNumber), "SETTLE");
});

test("rejects unsuccessful or malformed verification responses", () => {
  assert.equal(getTorobPayVerificationDecision({ successful: false }, 1250000, orderNumber), "REVIEW");
  assert.equal(getTorobPayVerificationDecision(null, 1250000, orderNumber), "REVIEW");
  assert.equal(getTorobPayVerificationDecision({}, 1250000, orderNumber), "REVIEW");
});

test("requires provider verification to return both matching transaction id and amount", () => {
  assert.equal(getTorobPayVerificationDecision({
    successful: true, response: { transactionId: orderNumber },
  }, 1250000, orderNumber), "REVIEW");
  assert.equal(getTorobPayVerificationDecision({
    successful: true, response: { amount: 1250000 },
  }, 1250000, orderNumber), "REVIEW");
  assert.equal(getTorobPayVerificationDecision({
    successful: true, response: {},
  }, 1250000, orderNumber), "REVIEW");
});

test("routes order and amount mismatches to manual review", () => {
  assert.equal(getTorobPayVerificationDecision({
    successful: true, response: { transactionId: "OTHER", amount: 1250000 },
  }, 1250000, orderNumber), "REVIEW");
  assert.equal(getTorobPayVerificationDecision({
    successful: true, response: { transactionId: orderNumber, amount: 1249999 },
  }, 1250000, orderNumber), "REVIEW");
});

test("requires a safe positive expected rial amount", () => {
  assert.equal(getTorobPayVerificationDecision({ successful: true }, 0, orderNumber), "REVIEW");
  assert.equal(getTorobPayVerificationDecision({ successful: true }, Number.MAX_SAFE_INTEGER + 1, orderNumber), "REVIEW");
});

test("accepts a successful settlement response with a valid provider transaction id", () => {
  assert.equal(getTorobPaySettlementDecision({ successful: true, response: { transactionId: "TP-123" } }, "TP-123"), "SETTLE");
  assert.equal(getTorobPaySettlementDecision({ successful: true, response: { transactionId: 12345 } }, "12345"), "SETTLE");
});

test("keeps unsuccessful or malformed settlement responses pending for review", () => {
  assert.equal(getTorobPaySettlementDecision({ successful: false }), "REVIEW");
  assert.equal(getTorobPaySettlementDecision(null), "REVIEW");
  assert.equal(getTorobPaySettlementDecision({ successful: true }), "REVIEW");
  assert.equal(getTorobPaySettlementDecision({ successful: true, response: {} }), "REVIEW");
  assert.equal(getTorobPaySettlementDecision({ successful: true, response: { transactionId: "" } }), "REVIEW");
  assert.equal(getTorobPaySettlementDecision({ successful: true, response: { transactionId: "x".repeat(129) } }), "REVIEW");
  assert.equal(getTorobPaySettlementDecision({ successful: true, response: { transactionId: "OTHER" } }, "EXPECTED"), "REVIEW");
  assert.equal(getTorobPaySettlementDecision({ successful: true, response: { transactionId: "EXPECTED" } }, "EXPECTED"), "SETTLE");
  assert.equal(getTorobPaySettlementDecision({ successful: true, response: { transactionId: "TP-123" } }), "REVIEW");
});
