import type { MessageKind, Parcel, ParcelStatus } from "./types.ts";

// Short, plain messages that read well on WhatsApp and fit in two SMS segments.
const PROGRESS: Partial<Record<ParcelStatus, string>> = {
  loaded: "is loaded and leaving Johannesburg soon",
  at_border: "has reached Beitbridge border",
  cleared: "has cleared customs at Beitbridge",
  out_for_delivery: "is out for delivery",
};

export type Draft = { to: string; kind: MessageKind; body: string };

export function messagesFor(event: ParcelStatus, parcel: Parcel, carrierName: string, baseUrl: string): Draft[] {
  const track = `${baseUrl.replace(/\/$/, "")}/t/${parcel.trackingCode}`;
  const first = (name: string) => name.trim().split(/\s+/)[0];

  if (event === "received") {
    const out: Draft[] = [
      {
        to: parcel.recipient.phone,
        kind: "parcel_received_recipient",
        body: `Hi ${first(parcel.recipient.name)}, ${parcel.sender.name} is sending you a parcel with ${carrierName} (${parcel.trackingCode}). Track it: ${track}`,
      },
    ];
    if (parcel.deliveryPin) {
      out.push({
        to: parcel.sender.phone,
        kind: "parcel_received_sender",
        body: `${carrierName} has your parcel for ${parcel.recipient.name} (${parcel.trackingCode}). Send ${first(parcel.recipient.name)} this delivery PIN: ${parcel.deliveryPin}. The driver needs it at hand-over. Track: ${track}`,
      });
    }
    return out;
  }
  if (event === "delivered") {
    const who = parcel.pod?.receivedBy ?? parcel.recipient.name;
    return [
      {
        to: parcel.sender.phone,
        kind: "parcel_delivered_sender",
        body: `Your parcel ${parcel.trackingCode} was delivered to ${who} in ${parcel.recipient.city}. Thank you for using ${carrierName}.`,
      },
    ];
  }
  const phrase = PROGRESS[event];
  if (!phrase) return [];
  return [
    {
      to: parcel.recipient.phone,
      kind: "parcel_progress",
      body: `Your parcel ${parcel.trackingCode} from ${parcel.sender.name} ${phrase}. Track: ${track}`,
    },
  ];
}
