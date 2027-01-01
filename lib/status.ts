import { PARCEL_STATUSES, type ParcelStatus, type TripStatus } from "./types.ts";

const ORDER = PARCEL_STATUSES.map((s) => s.id) as ParcelStatus[];
export const rank = (s: ParcelStatus) => ORDER.indexOf(s);

/** Statuses a carrier can set by scanning. "delivered" needs proof of delivery instead. */
export const SCAN_STATUSES = ["loaded", "at_border", "cleared", "out_for_delivery"] as const satisfies readonly ParcelStatus[];
export type ScanStatus = (typeof SCAN_STATUSES)[number];

export type MoveCheck = { ok: true } | { ok: false; reason: string };

/** Parcels only move forward, and only proof of delivery can mark one delivered. */
export function checkMove(from: ParcelStatus, to: ParcelStatus): MoveCheck {
  if (to === "delivered") return { ok: false, reason: "Use the delivery form, with the recipient's PIN, to mark a parcel delivered." };
  if (from === "delivered") return { ok: false, reason: "This parcel has already been delivered." };
  if (rank(to) === rank(from)) return { ok: false, reason: "Already at that step." };
  if (rank(to) < rank(from)) return { ok: false, reason: "Parcels can't go back a step." };
  return { ok: true };
}

/** The parcel status that matches each trip stage, used for whole-trip updates. */
export const TRIP_TO_PARCEL: Record<TripStatus, ParcelStatus> = {
  loading: "loaded",
  departed: "loaded",
  at_border: "at_border",
  cleared: "cleared",
  arrived: "out_for_delivery",
};

export function isScanStatus(v: unknown): v is ScanStatus {
  return typeof v === "string" && (SCAN_STATUSES as readonly string[]).includes(v);
}
