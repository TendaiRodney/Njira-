import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { authCodePayload, parseReceipts, postMessage, templatePayload, verifySignature } from "../lib/whatsapp.ts";
import { WHATSAPP_TEMPLATES, messagesFor } from "../lib/templates.ts";
import type { Parcel } from "../lib/types.ts";

process.env.NJIRA_DATA_FILE = path.join(mkdtempSync(path.join(tmpdir(), "njira-wa-")), "db.json");
const store = await import("../lib/store.ts");

const cfg = { token: "T", phoneNumberId: "123", apiVersion: "v26.0", language: "en", apiBase: "https://graph.facebook.com" };

test("template payload uses named parameters and the tracking button", () => {
  const p = templatePayload("+263771234567", { name: "njira_parcel_update", params: { tracking_code: "NJ-7KQ4XM", update: "is out for delivery" }, trackingCode: "NJ-7KQ4XM" }, "en");
  assert.equal(p.type, "template");
  assert.deepEqual(p.template.language, { code: "en" });
  assert.deepEqual(p.template.components[0], {
    type: "body",
    parameters: [
      { type: "text", parameter_name: "tracking_code", text: "NJ-7KQ4XM" },
      { type: "text", parameter_name: "update", text: "is out for delivery" },
    ],
  });
  assert.deepEqual(p.template.components[1], { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: "NJ-7KQ4XM" }] });
});

test("sign-in code goes in both the body and the copy button", () => {
  const p = authCodePayload("+263771234567", "123456", "njira_login_code", "en");
  assert.deepEqual(p.template.components.map((c) => c.parameters[0].text), ["123456", "123456"]);
});

test("every message names a defined template whose parameters it fills exactly", () => {
  const parcel = {
    id: "p", carrierId: "c", trackingCode: "NJ-7KQ4XM", sender: { name: "Rudo", phone: "+27821234567" },
    recipient: { name: "Sipho", phone: "+263771234567", city: "Bulawayo", address: "" }, description: "", pieces: 1, weightKg: null,
    declaredValue: { cents: 1, currency: "USD" }, fee: { cents: 1, currency: "USD" }, payment: "paid", status: "received",
    events: [], tripId: null, deliveryPin: "0427", pod: null, createdAt: "",
  } as Parcel;
  const drafts = (["received", "loaded", "at_border", "cleared", "out_for_delivery", "delivered"] as const).flatMap((e) => messagesFor(e, parcel, "Moyo", "https://x"));
  assert.equal(drafts.length, 7);
  for (const d of drafts) {
    const def = WHATSAPP_TEMPLATES.find((t) => t.name === d.template.name)!;
    assert.ok(def, d.template.name);
    const placeholders = [...def.body.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
    assert.deepEqual(new Set(Object.keys(d.template.params)), new Set(placeholders), d.template.name);
    assert.deepEqual(new Set(Object.keys(def.examples)), new Set(placeholders), `${def.name} examples`);
    assert.equal(Boolean(d.template.trackingCode), def.trackButton, `${def.name} button`);
  }
});

test("templates neither start nor end with a parameter (Meta rejects those)", () => {
  for (const t of WHATSAPP_TEMPLATES) {
    assert.doesNotMatch(t.body, /^\{\{/, t.name);
    assert.doesNotMatch(t.body, /\}\}\.?$/, t.name);
    assert.match(t.name, /^[a-z0-9_]+$/);
  }
});

test("webhook signatures are checked against the raw body", () => {
  const body = '{"entry":[]}';
  const sig = "sha256=" + createHmac("sha256", "secret").update(body).digest("hex");
  assert.equal(verifySignature(body, sig, "secret"), true);
  assert.equal(verifySignature(body + " ", sig, "secret"), false);
  assert.equal(verifySignature(body, sig, "other"), false);
  assert.equal(verifySignature(body, null, "secret"), false);
});

test("receipts are read from status webhooks and failures explained", () => {
  const payload = {
    object: "whatsapp_business_account",
    entry: [{ id: "waba", changes: [{ field: "messages", value: { statuses: [
      { id: "wamid.A", status: "delivered", timestamp: "1", recipient_id: "263771234567" },
      { id: "wamid.B", status: "failed", errors: [{ code: 131026, title: "Message undeliverable" }] },
      { id: "wamid.C", status: "played" },
    ] } }] }],
  };
  const r = parseReceipts(payload);
  assert.equal(r.length, 2);
  assert.deepEqual(r[0], { id: "wamid.A", status: "delivered" });
  assert.match(r[1].error!, /can't receive WhatsApp.*131026/);
  assert.deepEqual(parseReceipts({ nope: true }), []);
});

test("sending reports success, permanent errors and retryable errors", async () => {
  const fake = (status: number, json: object) => (async () => new Response(JSON.stringify(json), { status })) as unknown as typeof fetch;
  assert.deepEqual(await postMessage(cfg, {}, fake(200, { messages: [{ id: "wamid.X" }] })), { ok: true, id: "wamid.X" });
  const bad = await postMessage(cfg, {}, fake(400, { error: { code: 132001, message: "Template name does not exist" } }));
  assert.equal(bad.ok, false);
  assert.equal(!bad.ok && bad.retry, false);
  const busy = await postMessage(cfg, {}, fake(500, { error: { code: 1, message: "oops" } }));
  assert.equal(!busy.ok && busy.retry, true);
  const down = await postMessage(cfg, {}, (async () => { throw new Error("ECONNRESET"); }) as unknown as typeof fetch);
  assert.equal(!down.ok && down.retry, true);
});

test("delivery receipts only move a message forward, and retryable failures stay queued", async () => {
  const base = {
    carrierId: "cw", sender: { name: "S", phone: "+27821234567" }, recipient: { name: "R", phone: "+263771234567", city: "Harare", address: "" },
    description: "Box", pieces: 1, weightKg: null, declaredValue: { cents: 1, currency: "USD" as const }, fee: { cents: 1, currency: "USD" as const },
    payment: "paid" as const, deliveryPin: "",
  };
  await store.createParcel(base, () => "NJ-WAWAWA");
  const [m] = await store.listMessages("cw");
  await store.markMessage(m.id, { ok: false, provider: "whatsapp", error: "timeout", retry: true });
  assert.equal((await store.listMessages("cw"))[0].status, "queued");
  await store.markMessage(m.id, { ok: true, provider: "whatsapp", providerMessageId: "wamid.Z" });
  await store.applyDeliveryReceipt("wamid.Z", "read");
  await store.applyDeliveryReceipt("wamid.Z", "delivered"); // late, out of order
  assert.equal((await store.listMessages("cw"))[0].status, "read");
  await store.applyDeliveryReceipt("wamid.Z", "failed", "x");
  assert.equal((await store.listMessages("cw"))[0].status, "read");
  assert.equal(await store.applyDeliveryReceipt("wamid.unknown", "read"), false);
});
