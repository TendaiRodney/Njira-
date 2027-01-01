// WhatsApp Cloud API (direct with Meta). Pure helpers here; network calls in sendTemplate.
import { createHmac, timingSafeEqual } from "node:crypto";
import type { TemplateRef } from "./templates.ts";

export type WhatsAppConfig = {
  token: string;
  phoneNumberId: string;
  apiVersion: string; // e.g. v26.0
  language: string; // template language code, e.g. en
  apiBase: string; // https://graph.facebook.com; overridable for local testing
};

export function whatsappConfig(env: NodeJS.ProcessEnv = process.env): WhatsAppConfig | null {
  const token = env.WHATSAPP_TOKEN;
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) return null;
  return {
    token,
    phoneNumberId,
    apiVersion: env.WHATSAPP_API_VERSION ?? "v26.0",
    language: env.WHATSAPP_TEMPLATE_LANG ?? "en",
    apiBase: env.WHATSAPP_API_BASE ?? "https://graph.facebook.com",
  };
}

/** Request body for a utility template with named body parameters and an optional URL button. */
export function templatePayload(to: string, ref: TemplateRef, language: string) {
  const components: object[] = [
    {
      type: "body",
      parameters: Object.entries(ref.params).map(([parameter_name, text]) => ({ type: "text", parameter_name, text })),
    },
  ];
  if (ref.trackingCode) {
    components.push({ type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: ref.trackingCode }] });
  }
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "template",
    template: { name: ref.name, language: { code: language }, components },
  };
}

/** Request body for the copy-code sign-in template. Meta requires the code in the body and the button. */
export function authCodePayload(to: string, code: string, templateName: string, language: string) {
  return {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to,
    type: "template",
    template: {
      name: templateName,
      language: { code: language },
      components: [
        { type: "body", parameters: [{ type: "text", text: code }] },
        { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] },
      ],
    },
  };
}

export type SendResult = { ok: true; id: string } | { ok: false; error: string; retry: boolean };

// Meta error codes worth explaining in plain words on the Messages page.
const FRIENDLY: Record<number, string> = {
  131026: "This number can't receive WhatsApp messages (not on WhatsApp, or an old app).",
  131047: "More than 24 hours since the customer last wrote; only approved templates can be sent.",
  131049: "WhatsApp held this message back to protect the customer's experience. It may go through later.",
  131056: "Too many messages to this number in a short time.",
  132000: "The template's parameters don't match the approved template.",
  132001: "The template doesn't exist or isn't approved yet in this language.",
  130429: "Sending too fast. Will try again.",
  131048: "Sending limited because of low message quality.",
  190: "The WhatsApp access token is invalid or expired.",
};

export function describeError(code: number | undefined, message: string | undefined): string {
  return (code && FRIENDLY[code]) || message || "WhatsApp rejected the message.";
}

export async function postMessage(cfg: WhatsAppConfig, body: object, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  let res: Response;
  try {
    res = await fetchImpl(`${cfg.apiBase}/${cfg.apiVersion}/${cfg.phoneNumberId}/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${cfg.token}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    return { ok: false, error: `Couldn't reach WhatsApp: ${(e as Error).message}`, retry: true };
  }
  const json = (await res.json().catch(() => ({}))) as {
    messages?: { id: string }[];
    error?: { code?: number; message?: string };
  };
  if (res.ok && json.messages?.[0]?.id) return { ok: true, id: json.messages[0].id };
  const code = json.error?.code;
  return {
    ok: false,
    error: describeError(code, json.error?.message) + (code ? ` (code ${code})` : ""),
    retry: res.status >= 500 || code === 130429 || code === 131056,
  };
}

/** Checks Meta's X-Hub-Signature-256 header: HMAC-SHA256 of the raw body with the app secret. */
export function verifySignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!header?.startsWith("sha256=")) return false;
  const expected = Buffer.from(createHmac("sha256", appSecret).update(rawBody, "utf8").digest("hex"));
  const given = Buffer.from(header.slice(7));
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export type Receipt = { id: string; status: "sent" | "delivered" | "read" | "failed"; error?: string };

/** Pulls message status updates out of a webhook payload; ignores everything else. */
export function parseReceipts(payload: unknown): Receipt[] {
  const out: Receipt[] = [];
  const entries = (payload as { entry?: unknown[] })?.entry;
  if (!Array.isArray(entries)) return out;
  for (const entry of entries as { changes?: { field?: string; value?: { statuses?: unknown[] } }[] }[]) {
    for (const change of entry.changes ?? []) {
      if (change.field !== "messages") continue;
      for (const s of (change.value?.statuses ?? []) as { id?: string; status?: string; errors?: { code?: number; title?: string; message?: string }[] }[]) {
        if (!s.id || !["sent", "delivered", "read", "failed"].includes(s.status ?? "")) continue;
        const err = s.errors?.[0];
        out.push({
          id: s.id,
          status: s.status as Receipt["status"],
          ...(s.status === "failed" ? { error: describeError(err?.code, err?.message ?? err?.title) + (err?.code ? ` (code ${err.code})` : "") } : {}),
        });
      }
    }
  }
  return out;
}
