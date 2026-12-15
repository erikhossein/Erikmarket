import test from "node:test";
import assert from "node:assert/strict";
import { sellerProductEditMode } from "../src/lib/seller-product-edit-policy.mjs";

test("approved products require an admin-reviewed revision", () => {
  assert.equal(sellerProductEditMode("APPROVED"), "REVISION");
});

test("products already awaiting review cannot be edited again", () => {
  assert.equal(sellerProductEditMode("PENDING_REVIEW"), "LOCKED");
});

test("archived products are locked", () => {
  assert.equal(sellerProductEditMode("ARCHIVED"), "LOCKED");
});

test("draft and rejected products are resubmitted for review after editing", () => {
  assert.equal(sellerProductEditMode("DRAFT"), "RESUBMIT");
  assert.equal(sellerProductEditMode("REJECTED"), "RESUBMIT");
});
