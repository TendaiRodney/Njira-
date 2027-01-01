import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { signToken, verifyToken } from "../lib/token.ts";

process.env.NJIRA_DATA_FILE = path.join(mkdtempSync(path.join(tmpdir(), "njira-")), "db.json");
const store = await import("../lib/store.ts");

test("session tokens verify, and reject tampering and expiry", () => {
  const t = signToken({ uid: "u1", exp: Date.now() + 60_000 }, "s3cret");
  assert.equal(verifyToken(t, "s3cret")?.uid, "u1");
  assert.equal(verifyToken(t, "other"), null);
  assert.equal(verifyToken(t.replace(/^./, "x"), "s3cret"), null);
  assert.equal(verifyToken(signToken({ uid: "u1", exp: Date.now() - 1 }, "s3cret"), "s3cret"), null);
  assert.equal(verifyToken(undefined, "s3cret"), null);
});

test("users are created once per phone", async () => {
  const a = await store.findOrCreateUserByPhone("+263771234567");
  const b = await store.findOrCreateUserByPhone("+263771234567");
  assert.equal(a.id, b.id);
});

test("parcels are scoped to their carrier and get unique tracking codes", async () => {
  const codes = ["NJ-AAAAAA", "NJ-AAAAAA", "NJ-BBBBBB"];
  const make = () => codes.shift()!;
  const base = {
    sender: { name: "S", phone: "+27821234567" },
    recipient: { name: "R", phone: "+263771234567", city: "Bulawayo", address: "" },
    description: "Groceries",
    pieces: 1,
    weightKg: 10,
    declaredValue: { cents: 5000, currency: "USD" as const },
    fee: { cents: 2000, currency: "ZAR" as const },
    payment: "paid" as const,
    deliveryPin: "1234",
  };
  const p1 = await store.createParcel({ ...base, carrierId: "c1" }, make);
  const p2 = await store.createParcel({ ...base, carrierId: "c1" }, make);
  assert.equal(p1.trackingCode, "NJ-AAAAAA");
  assert.equal(p2.trackingCode, "NJ-BBBBBB");
  assert.equal((await store.listParcels("c1")).length, 2);
  assert.equal(await store.getParcel("c2", p1.id), null);
  assert.equal((await store.getParcelByTrackingCode("NJ-BBBBBB"))?.id, p2.id);
});

test("trips load parcels, move them along together, and delivery needs its own step", async () => {
  const mk = () => "NJ-" + Math.random().toString(36).slice(2, 8).toUpperCase();
  const base = {
    carrierId: "c9",
    sender: { name: "S", phone: "+27821234567" },
    recipient: { name: "R", phone: "+263771234567", city: "Harare", address: "" },
    description: "Box", pieces: 1, weightKg: null,
    declaredValue: { cents: 100, currency: "USD" as const },
    fee: { cents: 100, currency: "USD" as const },
    payment: "collect" as const, deliveryPin: "0001",
  };
  const a = await store.createParcel(base, mk);
  const b = await store.createParcel(base, mk);
  const trip = await store.createTrip({ carrierId: "c9", reference: "TRP-1", lane: "JNB-HRE", vehicleRegistration: "X", driverName: "D", departureDate: "2027-01-05" });
  assert.equal(await store.assignToTrip("c9", trip.id, [a.id, b.id]), 2);
  assert.equal(await store.assignToTrip("c9", trip.id, [a.id]), 0, "can't load twice");
  assert.equal(await store.removeFromTrip("c9", b.id), true);
  assert.equal((await store.listUnassignedParcels("c9")).length, 1);
  assert.equal(await store.setTripStatus("c9", trip.id, "cleared"), 1);
  assert.equal((await store.getParcel("c9", a.id))?.status, "cleared");
  assert.equal(await store.removeFromTrip("c9", a.id), false, "can't unload after departure");
  assert.equal((await store.updateParcelStatus("c9", a.id, "at_border")).ok, false);
  assert.equal((await store.updateParcelStatus("c9", a.id, "out_for_delivery")).ok, true);
  const pod = { receivedBy: "R", at: new Date().toISOString(), pinVerified: true, photo: null, cashCollected: true };
  assert.equal((await store.recordDelivery("c9", a.id, pod)).ok, true);
  assert.equal((await store.recordDelivery("c9", a.id, pod)).ok, false);
  assert.equal((await store.getParcel("c9", a.id))?.status, "delivered");
});

test("parcel events queue messages, and payments attach only to the carrier's own parcels", async () => {
  const base = {
    carrierId: "c7",
    sender: { name: "Rudo", phone: "+27821234567" },
    recipient: { name: "Sipho", phone: "+263771234567", city: "Harare", address: "" },
    description: "Box", pieces: 1, weightKg: null,
    declaredValue: { cents: 100, currency: "USD" as const }, fee: { cents: 100, currency: "USD" as const },
    payment: "paid" as const, deliveryPin: "1111",
  };
  const p = await store.createParcel(base, () => "NJ-MSGMSG");
  assert.equal((await store.listMessages("c7")).length, 2);
  await store.updateParcelStatus("c7", p.id, "at_border");
  const msgs = await store.listMessages("c7");
  assert.equal(msgs.length, 3);
  assert.equal(msgs[0].kind, "parcel_progress");
  await store.markMessage(msgs[0].id, { ok: true, provider: "test" });
  assert.equal((await store.listMessages("c7"))[0].status, "sent");
  assert.ok(await store.addPayment({ carrierId: "c7", parcelId: p.id, cents: 100, currency: "USD", method: "cash", reference: "", settlesFee: false }));
  assert.equal(await store.addPayment({ carrierId: "other", parcelId: p.id, cents: 100, currency: "USD", method: "cash", reference: "", settlesFee: false }), null);
});
