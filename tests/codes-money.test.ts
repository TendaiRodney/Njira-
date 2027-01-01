import { test } from "node:test";
import assert from "node:assert/strict";
import { newTrackingCode, isTrackingCode, normalizeTrackingCode, newOtp } from "../lib/codes.ts";
import { parseAmount, formatMoney } from "../lib/money.ts";

test("tracking codes are well formed and avoid look-alike characters", () => {
  for (let i = 0; i < 500; i++) {
    const c = newTrackingCode();
    assert.ok(isTrackingCode(c), c);
    assert.doesNotMatch(c.slice(3), /[01ILOS5]/);
  }
});

test("typed tracking codes are normalised", () => {
  assert.equal(normalizeTrackingCode("nj 7kq4xm"), "NJ-7KQ4XM");
  assert.equal(normalizeTrackingCode("7KQ4XM"), "NJ-7KQ4XM");
});

test("one-time codes are six digits", () => {
  for (let i = 0; i < 200; i++) assert.match(newOtp(), /^\d{6}$/);
});

test("amounts parse to cents", () => {
  assert.equal(parseAmount("120"), 12000);
  assert.equal(parseAmount("120.5"), 12050);
  assert.equal(parseAmount("1 200,75"), 120075);
  assert.equal(parseAmount("-5"), null);
  assert.equal(parseAmount("12.345"), null);
  assert.equal(parseAmount(""), null);
});

test("money formats with the right symbol", () => {
  assert.equal(formatMoney(12050, "USD"), "US$120.50");
  assert.equal(formatMoney(150000, "ZAR"), "R1,500.00");
});
