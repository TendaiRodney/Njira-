import { test } from "node:test";
import assert from "node:assert/strict";
import { checkMove } from "../lib/status.ts";
import { newDeliveryPin, pinMatches } from "../lib/pin.ts";

test("parcels move forward, can skip steps, never back", () => {
  assert.equal(checkMove("received", "loaded").ok, true);
  assert.equal(checkMove("loaded", "cleared").ok, true);
  assert.equal(checkMove("cleared", "at_border").ok, false);
  assert.equal(checkMove("loaded", "loaded").ok, false);
});

test("only proof of delivery marks a parcel delivered", () => {
  assert.equal(checkMove("out_for_delivery", "delivered").ok, false);
  assert.equal(checkMove("delivered", "out_for_delivery").ok, false);
});

test("delivery PINs are four digits and compare exactly", () => {
  for (let i = 0; i < 200; i++) assert.match(newDeliveryPin(), /^\d{4}$/);
  assert.equal(pinMatches("0427", "0427"), true);
  assert.equal(pinMatches("0427", " 04 27 "), true);
  assert.equal(pinMatches("0427", "427"), false);
  assert.equal(pinMatches("0427", "0428"), false);
});
