import type { MessageKind, Parcel, ParcelStatus } from "./types.ts";

// Meta rejects templates that start or end with a parameter, so each body opens and
// closes with plain words.
/**
 * Every parcel message is a WhatsApp utility template (Meta only allows templates when
 * the customer hasn't messaged us in the last 24 hours, which is almost always).
 * `body` is the same text rendered locally, used for the outbox and the test sender.
 * The template definitions Meta must approve live in WHATSAPP_TEMPLATES below.
 */
export type TemplateRef = {
  name: string;
  params: Record<string, string>; // named body parameters
  trackingCode?: string; // fills the "Track parcel" button's URL suffix
};

export type Draft = { to: string; kind: MessageKind; body: string; template: TemplateRef };

const UPDATE_PHRASE: Partial<Record<ParcelStatus, string>> = {
  loaded: "is loaded and leaving Johannesburg soon",
  at_border: "has reached Beitbridge border",
  cleared: "has cleared customs at Beitbridge",
  out_for_delivery: "is out for delivery",
};

const first = (name: string) => name.trim().split(/\s+/)[0];

export type TemplateDef = {
  name: string;
  body: string; // with {{named}} placeholders
  examples: Record<string, string>;
  trackButton: boolean;
};

export const WHATSAPP_TEMPLATES: TemplateDef[] = [
  {
    name: "njira_parcel_on_way",
    body: "Hi {{recipient_name}}, {{sender_name}} is sending you a parcel with {{carrier_name}}. Your tracking code is {{tracking_code}}. Tap below to follow it.",
    examples: { recipient_name: "Sipho", sender_name: "Rudo Ncube", carrier_name: "Moyo Cross-Border", tracking_code: "NJ-7KQ4XM" },
    trackButton: true,
  },
  {
    name: "njira_sender_pin",
    body: "Hello, {{carrier_name}} has your parcel for {{recipient_name}} (tracking code {{tracking_code}}). Send {{recipient_name}} this delivery PIN: {{delivery_pin}}. The driver asks for it at hand-over.",
    examples: { carrier_name: "Moyo Cross-Border", recipient_name: "Sipho", tracking_code: "NJ-7KQ4XM", delivery_pin: "0427" },
    trackButton: true,
  },
  {
    name: "njira_parcel_update",
    body: "Update on parcel {{tracking_code}} from {{sender_name}}: it {{update}}. Tap below to follow it.",
    examples: { tracking_code: "NJ-7KQ4XM", sender_name: "Rudo Ncube", update: "has reached Beitbridge border" },
    trackButton: true,
  },
  {
    name: "njira_parcel_delivered",
    body: "Your parcel {{tracking_code}} was delivered to {{received_by}} in {{city}}. Thank you for sending with {{carrier_name}}. Keep this message as your proof of delivery.",
    examples: { tracking_code: "NJ-7KQ4XM", received_by: "Sipho Ncube", city: "Bulawayo", carrier_name: "Moyo Cross-Border" },
    trackButton: false,
  },
];

export function renderTemplate(ref: TemplateRef, baseUrl: string): string {
  const def = WHATSAPP_TEMPLATES.find((t) => t.name === ref.name);
  if (!def) throw new Error(`Unknown template ${ref.name}`);
  const text = def.body.replace(/\{\{(\w+)\}\}/g, (_, k: string) => ref.params[k] ?? "");
  return def.trackButton && ref.trackingCode ? `${text} Track: ${baseUrl.replace(/\/$/, "")}/t/${ref.trackingCode}` : text;
}

export function messagesFor(event: ParcelStatus, parcel: Parcel, carrierName: string, baseUrl: string): Draft[] {
  const code = parcel.trackingCode;
  const make = (to: string, kind: MessageKind, name: string, params: Record<string, string>, track = true): Draft => {
    const template: TemplateRef = { name, params, ...(track ? { trackingCode: code } : {}) };
    return { to, kind, template, body: renderTemplate(template, baseUrl) };
  };

  if (event === "received") {
    const out = [
      make(parcel.recipient.phone, "parcel_received_recipient", "njira_parcel_on_way", {
        recipient_name: first(parcel.recipient.name), sender_name: parcel.sender.name, carrier_name: carrierName, tracking_code: code,
      }),
    ];
    if (parcel.deliveryPin) {
      out.push(
        make(parcel.sender.phone, "parcel_received_sender", "njira_sender_pin", {
          carrier_name: carrierName, recipient_name: first(parcel.recipient.name), tracking_code: code, delivery_pin: parcel.deliveryPin,
        }),
      );
    }
    return out;
  }
  if (event === "delivered") {
    return [
      make(parcel.sender.phone, "parcel_delivered_sender", "njira_parcel_delivered", {
        tracking_code: code, received_by: parcel.pod?.receivedBy ?? parcel.recipient.name, city: parcel.recipient.city, carrier_name: carrierName,
      }, false),
    ];
  }
  const update = UPDATE_PHRASE[event];
  if (!update) return [];
  return [make(parcel.recipient.phone, "parcel_progress", "njira_parcel_update", { tracking_code: code, sender_name: parcel.sender.name, update })];
}
