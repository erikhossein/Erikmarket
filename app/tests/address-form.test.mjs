import test from "node:test";
import assert from "node:assert/strict";
import { addressToForm, toAddressPayload } from "../src/lib/address-form.mjs";

test("maps persisted addressLine into the editable address field", () => {
  assert.deepEqual(addressToForm({
    id: "a1", title: "خانه", recipient: "علی", addressLine: "تهران، خیابان آزادی", isDefault: true
  }), {
    title: "خانه", recipient: "علی", phone: "", province: "", city: "",
    postalCode: "", address: "تهران، خیابان آزادی", isDefault: true
  });
});

test("normalizes absent persisted address fields for the form", () => {
  assert.deepEqual(addressToForm(), {
    title: "", recipient: "", phone: "", province: "", city: "",
    postalCode: "", address: "", isDefault: false
  });
});

test("serializes the form address under the API contract addressLine", () => {
  assert.deepEqual(toAddressPayload({
    title: "کار", recipient: "رضا", address: "اصفهان، خیابان چهارباغ", isDefault: false
  }), {
    title: "کار", recipient: "رضا", isDefault: false, addressLine: "اصفهان، خیابان چهارباغ"
  });
});

test("serializes an empty address consistently", () => {
  assert.deepEqual(toAddressPayload({ address: "" }), { addressLine: "" });
});
