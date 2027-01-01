import { test } from "node:test";
import assert from "node:assert/strict";
import { messagesFor } from "../lib/templates.ts";
import { estimateWait, isMonthEndPeak, formatHours } from "../lib/border.ts";
import { paymentStatus } from "../lib/payments.ts";
import type { BorderReport, Parcel, Payment } from "../lib/types.ts";

const parcel: Parcel = {
  id: "p1", carrierId: "c1", trackingCode: "NJ-7KQ4XM",
  sender: { name: "Rudo Ncube", phone: "+27821234567" },
  recipient: { name: "Sipho Ncube", phone: "+263771234567", city: "Bulawayo", address: "" },
  description: "Box", pieces: 1, weightKg: null,
  declaredValue: { cents: 100, currency: "ZAR" }, fee: { cents: 30000, currency: "ZAR" },
  payment: "collect", status: "received", events: [], tripId: null, deliveryPin: "0427", pod: null, createdAt: "",
};

test("intake messages the recipient with tracking and the sender with the PIN", () => {
  const m = messagesFor("received", parcel, "Moyo Transport", "https://njira.example/");
  assert.equal(m.length, 2);
  assert.equal(m[0].to, "+263771234567");
  assert.match(m[0].body, /^Hi Sipho, Rudo Ncube .*https:\/\/njira\.example\/t\/NJ-7KQ4XM$/);
  assert.equal(m[1].to, "+27821234567");
  assert.match(m[1].body, /PIN: 0427/);
  assert.doesNotMatch(m[0].body, /0427/, "the recipient message must not carry the PIN");
});

test("progress goes to the recipient, delivery to the sender, nothing for unknown steps", () => {
  assert.match(messagesFor("at_border", parcel, "X", "https://a").at(0)!.body, /reached Beitbridge/);
  assert.equal(messagesFor("delivered", parcel, "X", "https://a")[0].to, "+27821234567");
  for (const m of [...messagesFor("cleared", parcel, "X", "https://a"), ...messagesFor("received", parcel, "Moyo Transport", "https://a")]) {
    assert.ok(m.body.length <= 306, `fits two SMS segments: ${m.body.length}`);
  }
});

test("border estimate uses the median of recent reports in one direction", () => {
  const now = Date.parse("2027-01-10T12:00:00Z");
  const r = (h: number, agoH: number, direction: "northbound" | "southbound" = "northbound"): BorderReport => ({
    id: String(Math.random()), reporterId: "u", post: "beitbridge", direction, waitHours: h, queueKm: null, note: "",
    createdAt: new Date(now - agoH * 3600_000).toISOString(),
  });
  const reports = [r(4, 1), r(10, 2), r(6, 3), r(30, 8), r(1, 1, "southbound")];
  const e = estimateWait(reports, "northbound", now);
  assert.equal(e.medianHours, 6);
  assert.equal(e.reports, 3);
  assert.equal(e.confidence, "good");
  assert.equal(estimateWait([], "southbound", now).confidence, "none");
  assert.equal(formatHours(0.5), "30 min");
  assert.equal(formatHours(6), "6 h");
});

test("month-end peak covers the last five days and first two", () => {
  assert.equal(isMonthEndPeak(new Date(2027, 0, 28)), true);
  assert.equal(isMonthEndPeak(new Date(2027, 1, 1)), true);
  assert.equal(isMonthEndPeak(new Date(2027, 0, 15)), false);
});

test("payment status counts same-currency payments and honours settlesFee", () => {
  const pay = (cents: number, currency: "ZAR" | "USD", settlesFee = false): Payment => ({
    id: "x", carrierId: "c1", parcelId: "p1", cents, currency, method: "cash", reference: "", settlesFee, receivedAt: "",
  });
  assert.equal(paymentStatus(parcel, []).status, "unpaid");
  assert.deepEqual(paymentStatus(parcel, [pay(10000, "ZAR")]), { status: "part_paid", paidCents: 10000, balanceCents: 20000 });
  assert.equal(paymentStatus(parcel, [pay(10000, "ZAR"), pay(20000, "ZAR")]).status, "paid");
  assert.equal(paymentStatus(parcel, [pay(1700, "USD", true)]).status, "paid");
});
