"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { dispatchOutbox } from "@/lib/messaging.ts";
import { PAYMENT_METHODS, type PaymentMethod } from "@/lib/types.ts";
import { requireCarrier } from "@/lib/session.ts";
import { addPayment, createParcel } from "@/lib/store.ts";
import { newTrackingCode } from "@/lib/codes.ts";
import { newDeliveryPin } from "@/lib/pin.ts";
import { normalizePhone } from "@/lib/phone.ts";
import { isCurrency, parseAmount } from "@/lib/money.ts";

export type ParcelFormState = { error?: string };

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function createParcelAction(_prev: ParcelFormState, form: FormData): Promise<ParcelFormState> {
  const { user } = await requireCarrier();

  const senderName = text(form, "senderName");
  const recipientName = text(form, "recipientName");
  const city = text(form, "recipientCity");
  const description = text(form, "description");
  if (!senderName || !recipientName) return { error: "Add the sender's and the recipient's names." };
  if (!city) return { error: "Add the town or city the parcel is going to." };
  if (!description) return { error: "Describe what is in the parcel." };

  const sender = normalizePhone(text(form, "senderPhone"), "ZA");
  if (!sender.ok) return { error: `Sender phone: ${sender.error}` };
  const recipient = normalizePhone(text(form, "recipientPhone"), "ZW");
  if (!recipient.ok) return { error: `Recipient phone: ${recipient.error}` };

  const pieces = Number(text(form, "pieces") || "1");
  if (!Number.isInteger(pieces) || pieces < 1 || pieces > 500) return { error: "Number of pieces must be between 1 and 500." };
  const weightRaw = text(form, "weightKg");
  const weightKg = weightRaw ? Number(weightRaw.replace(",", ".")) : null;
  if (weightKg !== null && !(weightKg > 0 && weightKg < 30_000)) return { error: "Weight should be in kilograms, for example 25." };

  const declaredCurrency = text(form, "declaredCurrency");
  const feeCurrency = text(form, "feeCurrency");
  if (!isCurrency(declaredCurrency) || !isCurrency(feeCurrency)) return { error: "Pick a currency." };
  const declaredCents = parseAmount(text(form, "declaredValue"));
  if (declaredCents === null) return { error: "Declared value must be a number, for example 150 or 150.50." };
  const feeCents = parseAmount(text(form, "fee"));
  if (feeCents === null) return { error: "Fee must be a number, for example 350." };

  const payment = text(form, "payment") === "collect" ? "collect" : "paid";

  const parcel = await createParcel(
    {
      carrierId: user.id,
      sender: { name: senderName, phone: sender.e164 },
      recipient: { name: recipientName, phone: recipient.e164, city, address: text(form, "recipientAddress") },
      description,
      pieces,
      weightKg: weightKg === null ? null : Math.round(weightKg * 10) / 10,
      declaredValue: { cents: declaredCents, currency: declaredCurrency },
      fee: { cents: feeCents, currency: feeCurrency },
      payment,
      deliveryPin: newDeliveryPin(),
    },
    newTrackingCode,
  );
  if (payment === "paid") {
    const m = text(form, "paidMethod");
    const method: PaymentMethod = PAYMENT_METHODS.some((x) => x.id === m) ? (m as PaymentMethod) : "cash";
    await addPayment({ carrierId: user.id, parcelId: parcel.id, cents: feeCents, currency: feeCurrency, method, reference: text(form, "paidReference"), settlesFee: true });
  }
  after(dispatchOutbox);
  redirect(`/parcels/${parcel.id}?new=1`);
}
