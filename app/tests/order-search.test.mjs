import test from "node:test";
import assert from "node:assert/strict";
import { filterOrders } from "../src/lib/order-search.mjs";

const orders = [
  { id: "1", orderNumber: "ES-1001", status: "SHIPPED", items: [{ productName: "کفش ورزشی" }] },
  { id: "2", number: "ES-1002", status: "PENDING", items: [{ name: "تی‌شرت" }] },
  { id: "3", code: "ES-1003", orderStatus: "DELIVERED", lines: [{ title: "کاپشن" }] },
];

test("returns all orders for an empty query and ALL status", () => {
  assert.deepEqual(filterOrders(orders), orders);
});

test("searches order numbers and trims surrounding whitespace", () => {
  assert.deepEqual(filterOrders(orders, "  es-1002 "), [orders[1]]);
});

test("searches product names using the configured items field and Persian text", () => {
  assert.deepEqual(filterOrders(orders, "کفش"), [orders[0]]);
  assert.deepEqual(filterOrders(orders, "کاپشن", "ALL", "lines"), [orders[2]]);
});

test("filters by status and combines status with text search", () => {
  assert.deepEqual(filterOrders(orders, "", "PENDING"), [orders[1]]);
  assert.deepEqual(filterOrders(orders, "تی‌شرت", "SHIPPED"), []);
});

test("uses supported fallback order and item fields", () => {
  assert.deepEqual(filterOrders(orders, "ES-1003"), [orders[2]]);
  assert.deepEqual(filterOrders(orders, "تی‌شرت"), [orders[1]]);
});

test("safely ignores malformed order entries and non-array input", () => {
  assert.deepEqual(filterOrders([null, {}, ...orders]), [{}, ...orders]);
  assert.deepEqual(filterOrders(null), []);
});
