"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { dispatchOutbox } from "@/lib/messaging.ts";
import { requireCarrier } from "@/lib/session.ts";
import { assignToTrip, createTrip, getTrip, removeFromTrip, setTripStatus } from "@/lib/store.ts";
import { LANES, TRIP_STATUSES, type LaneId, type TripStatus } from "@/lib/types.ts";

export type TripFormState = { error?: string };

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function createTripAction(_prev: TripFormState, form: FormData): Promise<TripFormState> {
  const { user, carrier } = await requireCarrier();
  const lane = text(form, "lane");
  if (!LANES.some((l) => l.id === lane)) return { error: "Pick the route for this trip." };
  const vehicleRegistration = text(form, "vehicle").toUpperCase();
  if (!vehicleRegistration) return { error: "Pick the vehicle." };
  const departureDate = text(form, "departureDate");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departureDate)) return { error: "Pick a departure date." };
  const driverName = text(form, "driverName") || carrier.contactName;

  const reference = `TRP-${departureDate.slice(5).replace("-", "")}-${vehicleRegistration.replace(/\s/g, "")}`;
  const trip = await createTrip({ carrierId: user.id, reference, lane: lane as LaneId, vehicleRegistration, driverName, departureDate });
  redirect(`/trips/${trip.id}`);
}

export async function loadParcelsAction(tripId: string, form: FormData) {
  const { user } = await requireCarrier();
  const ids = form.getAll("parcel").map(String);
  await assignToTrip(user.id, tripId, ids);
  after(dispatchOutbox);
  revalidatePath(`/trips/${tripId}`);
}

export async function unloadParcelAction(tripId: string, parcelId: string) {
  const { user } = await requireCarrier();
  await removeFromTrip(user.id, parcelId);
  revalidatePath(`/trips/${tripId}`);
}

export async function setTripStatusAction(tripId: string, status: TripStatus) {
  const { user } = await requireCarrier();
  if (!TRIP_STATUSES.some((s) => s.id === status)) return;
  if (!(await getTrip(user.id, tripId))) return;
  await setTripStatus(user.id, tripId, status);
  after(dispatchOutbox);
  revalidatePath(`/trips/${tripId}`);
}
