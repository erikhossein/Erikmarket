import test from "node:test";
import assert from "node:assert/strict";
import { validateReturnItemSelection } from "../src/lib/return-item-selection.mjs";

const orderItems = [{ id: "line-a", quantity: 3 }, { id: "line-b", quantity: 2 }];

test("accepts selected order lines within remaining quantities", () => {
  assert.deepEqual(validateReturnItemSelection([{ orderItemId: "line-a", quantity: 2 }], orderItems, []), [
    { orderItemId: "line-a", quantity: 2 },
  ]);
});

test("subtracts quantities from active prior requests but ignores rejected requests", () => {
  const previous = [
    { status: "APPROVED", items: [{ orderItemId: "line-a", quantity: 2 }] },
    { status: "REJECTED", items: [{ orderItemId: "line-b", quantity: 2 }] },
  ];
  assert.equal(validateReturnItemSelection([{ orderItemId: "line-a", quantity: 2 }], orderItems, previous), null);
  assert.deepEqual(validateReturnItemSelection([{ orderItemId: "line-b", quantity: 2 }], orderItems, previous), [
    { orderItemId: "line-b", quantity: 2 },
  ]);
});

test("rejects unknown lines, duplicate lines, zero and excessive quantities", () => {
  assert.equal(validateReturnItemSelection([{ orderItemId: "missing", quantity: 1 }], orderItems), null);
  assert.equal(validateReturnItemSelection([{ orderItemId: "line-a", quantity: 1 }, { orderItemId: "line-a", quantity: 1 }], orderItems), null);
  assert.equal(validateReturnItemSelection([{ orderItemId: "line-a", quantity: 0 }], orderItems), null);
  assert.equal(validateReturnItemSelection([{ orderItemId: "line-a", quantity: 4 }], orderItems), null);
  assert.equal(validateReturnItemSelection([], orderItems), null);
  assert.equal(validateReturnItemSelection([{ orderItemId: "line-a", quantity: 1 }], orderItems, [null]), null);
  assert.equal(validateReturnItemSelection([{ orderItemId: "line-a", quantity: 1 }], orderItems, [{ status: "APPROVED" }]), null);
});
