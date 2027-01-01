"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { dispatchOutbox } from "@/lib/messaging.ts";
import { requireCarrier } from "@/lib/session.ts";
import { addPayment, getParcel, recordDelivery } from "@/lib/store.ts";
import { pinMatches } from "@/lib/pin.ts";
import { savePhoto } from "@/lib/uploads.ts";

export type DeliveryState = { error?: string };

export async function deliverAction(parcelId: string, _prev: DeliveryState, form: FormData): Promise<DeliveryState> {
  const { user } = await requireCarrier();
  const parcel = await getParcel(user.id, parcelId);
  if (!parcel) return { error: "Parcel not found." };
  if (parcel.status === "delivered") return { error: "This parcel has already been delivered." };

  const receivedBy = String(form.get("receivedBy") ?? "").trim();
  if (!receivedBy) return { error: "Write the name of the person who collected the parcel." };

  const pin = String(form.get("pin") ?? "");
  const noPin = form.get("noPin") === "on";
  let pinVerified = false;
  if (parcel.deliveryPin && !noPin) {
    if (!pinMatches(parcel.deliveryPin, pin)) return { error: "That PIN is wrong. Ask the recipient to check the message from the sender." };
    pinVerified = true;
  }

  const photoFile = form.get("photo");
  let photo: string | null = null;
  if (photoFile instanceof File && photoFile.size > 0) {
    const saved = await savePhoto(photoFile);
    if (!saved.ok) return { error: saved.error };
    photo = saved.name;
  }
  if (!pinVerified && !photo) return { error: "Without the PIN, take a photo of the recipient with the parcel as proof." };

  let cashCollected: boolean | null = null;
  if (parcel.payment === "collect") {
    cashCollected = form.get("cashCollected") === "on";
  }

  const result = await recordDelivery(user.id, parcel.id, {
    receivedBy,
    at: new Date().toISOString(),
    pinVerified,
    photo,
    cashCollected,
  });
  if (!result.ok) return { error: result.reason };
  if (cashCollected) {
    await addPayment({ carrierId: user.id, parcelId: parcel.id, cents: parcel.fee.cents, currency: parcel.fee.currency, method: "cash", reference: "Collected on delivery", settlesFee: true });
  }
  after(dispatchOutbox);
  redirect(`/parcels/${parcel.id}?delivered=1`);
}
