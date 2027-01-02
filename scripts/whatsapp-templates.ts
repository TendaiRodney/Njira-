// Creates Njira's WhatsApp message templates in your WhatsApp Business account, or lists their review status.
//
//   node --env-file=.env.local scripts/whatsapp-templates.ts create
//   node --env-file=.env.local scripts/whatsapp-templates.ts status
//
// Needs WHATSAPP_TOKEN, WHATSAPP_WABA_ID and NEXT_PUBLIC_BASE_URL (the app's public https address,
// which goes into the "Track parcel" button). Meta reviews templates, usually within 24 hours.
import { WHATSAPP_TEMPLATES } from "../lib/templates.ts";

const token = process.env.WHATSAPP_TOKEN;
const waba = process.env.WHATSAPP_WABA_ID;
const base = (process.env.NEXT_PUBLIC_BASE_URL ?? "").replace(/\/$/, "");
const version = process.env.WHATSAPP_API_VERSION ?? "v26.0";
const language = process.env.WHATSAPP_TEMPLATE_LANG ?? "en";
const authName = process.env.WHATSAPP_AUTH_TEMPLATE ?? "njira_login_code";

function fail(msg: string): never {
  console.error(msg);
  process.exit(1);
}
if (!token || !waba) fail("Set WHATSAPP_TOKEN and WHATSAPP_WABA_ID first (see docs/WHATSAPP_SETUP.md).");

const api = `https://graph.facebook.com/${version}/${waba}/message_templates`;

async function call(method: "GET" | "POST", url: string, body?: object) {
  const res = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { ok: res.ok, json: (await res.json()) as any };
}

async function create() {
  if (!base.startsWith("https://")) fail("NEXT_PUBLIC_BASE_URL must be the app's public https address, e.g. https://njira.example.com");
  for (const t of WHATSAPP_TEMPLATES) {
    const components: object[] = [
      {
        type: "body",
        text: t.body,
        example: { body_text_named_params: Object.entries(t.examples).map(([param_name, example]) => ({ param_name, example })) },
      },
    ];
    if (t.trackButton) {
      components.push({
        type: "buttons",
        buttons: [{ type: "url", text: "Track parcel", url: `${base}/t/{{1}}`, example: [`${base}/t/NJ-7KQ4XM`] }],
      });
    }
    const r = await call("POST", api, { name: t.name, language, category: "utility", parameter_format: "named", components });
    console.log(r.ok ? `✓ ${t.name}: ${r.json.status}` : `✗ ${t.name}: ${r.json.error?.error_user_msg ?? r.json.error?.message}`);
  }
  const auth = await call("POST", api, {
    name: authName,
    language,
    category: "authentication",
    message_send_ttl_seconds: 600,
    components: [
      { type: "body", add_security_recommendation: true },
      { type: "footer", code_expiration_minutes: 10 },
      { type: "buttons", buttons: [{ type: "otp", otp_type: "copy_code", text: "Copy code" }] },
    ],
  });
  console.log(auth.ok ? `✓ ${authName}: ${auth.json.status}` : `✗ ${authName}: ${auth.json.error?.error_user_msg ?? auth.json.error?.message}`);
}

async function status() {
  const names = new Set([...WHATSAPP_TEMPLATES.map((t) => t.name), authName]);
  const r = await call("GET", `${api}?fields=name,status,category,language,rejected_reason&limit=100`);
  if (!r.ok) fail(r.json.error?.message ?? "Couldn't list templates.");
  const mine = (r.json.data as any[]).filter((t) => names.has(t.name));
  for (const n of names) {
    const t = mine.find((x) => x.name === n);
    console.log(`${n.padEnd(26)} ${t ? `${t.status}${t.rejected_reason && t.rejected_reason !== "NONE" ? ` (${t.rejected_reason})` : ""}` : "not created"}`);
  }
}

const cmd = process.argv[2];
if (cmd === "create") await create();
else if (cmd === "status") await status();
else fail("Usage: node --env-file=.env.local scripts/whatsapp-templates.ts create|status");
