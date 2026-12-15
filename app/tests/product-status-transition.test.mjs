import test from "node:test";
import assert from "node:assert/strict";
import { compareAndSwapProductStatus } from "../src/lib/product-status-transition.mjs";

test("updates only when the product still has the status originally reviewed", async () => {
  const calls = [];
  const tx = {
    product: {
      async updateMany(args) {
        calls.push(args);
        return { count: 1 };
      },
      async findUniqueOrThrow(args) {
        calls.push(args);
        return { id: "product-1", status: "APPROVED" };
      },
    },
  };

  const result = await compareAndSwapProductStatus(tx, {
    productId: "product-1",
    previousStatus: "PENDING_REVIEW",
    newStatus: "APPROVED",
  });

  assert.deepEqual(calls[0], {
    where: { id: "product-1", status: "PENDING_REVIEW" },
    data: { status: "APPROVED" },
  });
  assert.deepEqual(calls[1], { where: { id: "product-1" } });
  assert.equal(result.status, "APPROVED");
});

test("rejects a stale review and does not read or log a changed product", async () => {
  let readCount = 0;
  const tx = {
    product: {
      async updateMany() {
        return { count: 0 };
      },
      async findUniqueOrThrow() {
        readCount += 1;
        throw new Error("must not be called");
      },
    },
  };

  await assert.rejects(
    compareAndSwapProductStatus(tx, {
      productId: "product-1",
      previousStatus: "PENDING_REVIEW",
      newStatus: "REJECTED",
    }),
    { message: "PRODUCT_STATUS_CONFLICT" },
  );
  assert.equal(readCount, 0);
});

test("allows only one of two concurrent decisions based on the same previous status", async () => {
  let currentStatus = "PENDING_REVIEW";
  const tx = {
    product: {
      async updateMany({ where, data }) {
        if (where.id !== "product-1" || where.status !== currentStatus) {
          return { count: 0 };
        }
        currentStatus = data.status;
        return { count: 1 };
      },
      async findUniqueOrThrow() {
        return { id: "product-1", status: currentStatus };
      },
    },
  };

  const decisions = await Promise.allSettled([
    compareAndSwapProductStatus(tx, {
      productId: "product-1",
      previousStatus: "PENDING_REVIEW",
      newStatus: "APPROVED",
    }),
    compareAndSwapProductStatus(tx, {
      productId: "product-1",
      previousStatus: "PENDING_REVIEW",
      newStatus: "REJECTED",
    }),
  ]);

  assert.equal(decisions.filter((item) => item.status === "fulfilled").length, 1);
  const rejected = decisions.find((item) => item.status === "rejected");
  assert.equal(rejected.reason.message, "PRODUCT_STATUS_CONFLICT");
  assert.ok(["APPROVED", "REJECTED"].includes(currentStatus));
});
