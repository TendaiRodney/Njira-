"use server";

import { revalidatePath } from "next/cache";
import { requireCarrier } from "@/lib/session.ts";
import { addPayment } from "@/lib/store.ts";
import { isCurrency, parseAmount } from "@/lib/money.ts";
import { PAYMENT_METHODS, type PaymentMethod } from "@/lib/types.ts";

export type PaymentFormState = { error?: string; saved?: number };

export async function recordPaymentAction(parcelId: string, _prev: PaymentFormState, form: FormData): Promise<PaymentFormState> {
  const { user } = await requireCarrier();
  const cents = parseAmount(String(form.get("amount") ?? ""));
  if (!cents) return { error: "Enter the amount received, for example 350." };
  const currency = String(form.get("currency") ?? "");
  if (!isCurrency(currency)) return { error: "Pick a currency." };
  const method = String(form.get("method") ?? "");
  if (!PAYMENT_METHODS.some((m) => m.id === method)) return { error: "Pick how it was paid." };
  const saved = await addPayment({
    carrierId: user.id,
    parcelId,
    cents,
    currency,
    method: method as PaymentMethod,
    reference: String(form.get("reference") ?? "").trim().slice(0, 80),
    settlesFee: form.get("settlesFee") === "on",
  });
  if (!saved) return { error: "Parcel not found." };
  revalidatePath(`/parcels/${parcelId}`);
  return { saved: Date.now() };
}
