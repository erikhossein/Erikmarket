import test from "node:test";
import assert from "node:assert/strict";
import {
  buildSellerQuestionOwnershipWhere,
  buildSellerReviewOwnershipWhere,
} from "../src/lib/seller-feedback-scope.mjs";

test("seller question lists are restricted to the authenticated seller", () => {
  assert.deepEqual(buildSellerQuestionOwnershipWhere("seller-A"), { sellerId: "seller-A" });
});

test("seller question answers retain both question id and seller ownership", () => {
  assert.deepEqual(buildSellerQuestionOwnershipWhere("seller-A", "question-1"), {
    id: "question-1", sellerId: "seller-A",
  });
});

test("seller review lists are restricted through product ownership", () => {
  assert.deepEqual(buildSellerReviewOwnershipWhere("seller-A"), { product: { sellerId: "seller-A" } });
});

test("seller review replies retain both review id and product ownership", () => {
  assert.deepEqual(buildSellerReviewOwnershipWhere("seller-A", "review-1"), {
    id: "review-1", product: { sellerId: "seller-A" },
  });
});

test("feedback ownership scopes reject missing seller identity", () => {
  assert.throws(() => buildSellerQuestionOwnershipWhere(" "), /verified seller id/);
  assert.throws(() => buildSellerReviewOwnershipWhere(null), /verified seller id/);
});
