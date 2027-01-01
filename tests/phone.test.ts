import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePhone, formatPhone } from "../lib/phone.ts";

test("local Zimbabwe formats become E.164", () => {
  for (const input of ["0771234567", "077 123 4567", "+263 77 123 4567", "00263771234567", "(077) 123-4567"]) {
    assert.deepEqual(normalizePhone(input), { ok: true, e164: "+263771234567", country: "ZW" }, input);
  }
});

test("South African numbers are recognised from +27 or a ZA default", () => {
  assert.deepEqual(normalizePhone("+27 82 123 4567"), { ok: true, e164: "+27821234567", country: "ZA" });
  assert.deepEqual(normalizePhone("082 123 4567", "ZA"), { ok: true, e164: "+27821234567", country: "ZA" });
});

test("bad numbers are rejected", () => {
  assert.equal(normalizePhone("0241234567").ok, false); // Zimbabwe landline
  assert.equal(normalizePhone("07712345").ok, false); // too short
  assert.equal(normalizePhone("+44 7700 900123").ok, false); // UK
  assert.equal(normalizePhone("077-abc").ok, false);
});

test("formatting groups digits", () => {
  assert.equal(formatPhone("+263771234567"), "+263 77 123 4567");
  assert.equal(formatPhone("+27821234567"), "+27 82 123 4567");
});
