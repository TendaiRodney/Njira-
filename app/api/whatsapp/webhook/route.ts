import { applyDeliveryReceipt } from "@/lib/store.ts";
import { parseReceipts, verifySignature } from "@/lib/whatsapp.ts";

// Meta calls this once with GET to check the verify token, then POSTs delivery receipts.

export async function GET(req: Request) {
  const url = new URL(req.url);
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (expected && url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === expected) {
    return new Response(url.searchParams.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Forbidden", { status: 403 });
}

export async function POST(req: Request) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  const raw = await req.text();
  if (!secret || !verifySignature(raw, req.headers.get("x-hub-signature-256"), secret)) {
    return new Response("Bad signature", { status: 401 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new Response("Bad JSON", { status: 400 });
  }
  for (const r of parseReceipts(payload)) await applyDeliveryReceipt(r.id, r.status, r.error);
  return new Response("OK", { status: 200 });
}
