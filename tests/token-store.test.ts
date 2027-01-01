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
  };
  const p1 = await store.createParcel({ ...base, carrierId: "c1" }, make);
  const p2 = await store.createParcel({ ...base, carrierId: "c1" }, make);
  assert.equal(p1.trackingCode, "NJ-AAAAAA");
  assert.equal(p2.trackingCode, "NJ-BBBBBB");
  assert.equal((await store.listParcels("c1")).length, 2);
  assert.equal(await store.getParcel("c2", p1.id), null);
  assert.equal((await store.getParcelByTrackingCode("NJ-BBBBBB"))?.id, p2.id);
});
