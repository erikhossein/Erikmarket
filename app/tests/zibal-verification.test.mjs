import test from "node:test";
import assert from "node:assert/strict";
import { getZibalVerificationDecision } from "../src/lib/zibal-verification.mjs";

test("settles only a first-time verified payment with the exact expected rial amount", () => {
  assert.equal(getZibalVerificationDecision({ result: 100, amount: 125000 }, 125000), "SETTLE");
});

test("routes a verified amount mismatch to manual review instead of allowing a retry", () => {
  assert.equal(getZibalVerificationDecision({ result: 100, amount: 124000 }, 125000), "REVIEW");
});

test("routes an already-verified trackId to manual review", () => {
  assert.equal(getZibalVerificationDecision({ result: 201 }, 125000), "REVIEW");
});

test("marks a payment failed only when Zibal explicitly reports it was not paid", () => {
  assert.equal(getZibalVerificationDecision({ result: 202 }, 125000), "FAILED");
});

test("keeps provider/configuration errors in manual review", () => {
  assert.equal(getZibalVerificationDecision({ result: 104 }, 125000), "REVIEW");
  assert.equal(getZibalVerificationDecision(null, 125000), "REVIEW");
});

test("does not settle when either rial amount is unsafe or invalid", () => {
  assert.equal(getZibalVerificationDecision({ result: 100, amount: 125000 }, Number.MAX_SAFE_INTEGER + 1), "REVIEW");
  assert.equal(getZibalVerificationDecision({ result: 100, amount: Number.MAX_SAFE_INTEGER + 1 }, 125000), "REVIEW");
  assert.equal(getZibalVerificationDecision({ result: 100, amount: 0 }, 0), "REVIEW");
});
