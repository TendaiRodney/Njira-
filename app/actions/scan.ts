"use server";

import { after } from "next/server";
import { requireCarrier } from "@/lib/session.ts";
import { dispatchOutbox } from "@/lib/messaging.ts";
import { assignToTrip, getParcelByTrackingCode, getTrip, updateParcelStatus } from "@/lib/store.ts";
import { isTrackingCode, normalizeTrackingCode } from "@/lib/codes.ts";
import { isScanStatus } from "@/lib/status.ts";
import { statusLabel } from "@/lib/types.ts";

export type ScanResult = {
  ok: boolean;
  message: string;
  code?: string;
  at: number; // lets the client tell one result from the next
};

/** Extracts a tracking code from a scanned QR (a tracking URL) or a typed code. */
function codeFrom(raw: string): string {
  const m = raw.match(/\/t\/([A-Za-z0-9-]+)\s*$/);
  return normalizeTrackingCode(m ? m[1] : raw);
}

export async function scanAction(_prev: ScanResult | null, form: FormData): Promise<ScanResult> {
  const { user } = await requireCarrier();
  const at = Date.now();
  after(dispatchOutbox);
  const status = String(form.get("status") ?? "");
  const tripId = String(form.get("tripId") ?? "");
  const code = codeFrom(String(form.get("code") ?? ""));

  if (!isTrackingCode(code)) return { ok: false, message: "That isn't a Njira label. Codes look like NJ-7KQ4XM.", at };
  const parcel = await getParcelByTrackingCode(code);
  if (!parcel || parcel.carrierId !== user.id) return { ok: false, code, message: `${code} is not one of your parcels.`, at };

  if (status === "loaded") {
    const trip = tripId ? await getTrip(user.id, tripId) : null;
    if (!trip) return { ok: false, code, message: "Pick the trip you are loading first.", at };
    if (parcel.tripId === trip.id) return { ok: false, code, message: `${code} is already on this trip.`, at };
    if (parcel.tripId) return { ok: false, code, message: `${code} is on another trip.`, at };
    const n = await assignToTrip(user.id, trip.id, [parcel.id]);
    return n === 1
      ? { ok: true, code, message: `${code} loaded on ${trip.reference} · for ${parcel.recipient.name}, ${parcel.recipient.city}`, at }
      : { ok: false, code, message: `${code} can't be loaded (status: ${statusLabel(parcel.status)}).`, at };
  }

  if (!isScanStatus(status)) return { ok: false, code, message: "Pick what you are scanning for.", at };
  const result = await updateParcelStatus(user.id, parcel.id, status);
  return result.ok
    ? { ok: true, code, message: `${code} → ${statusLabel(status)} · ${parcel.recipient.name}, ${parcel.recipient.city}`, at }
    : { ok: false, code, message: `${code}: ${result.reason}`, at };
}
