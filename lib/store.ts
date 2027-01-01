// Picks the storage backend: Postgres (Supabase) when DATABASE_URL is set, otherwise the
// local JSON file for development. Both export the same functions.
import * as json from "./store-json.ts";
import * as pg from "./store-pg.ts";

export type { SendOutcome } from "./store-json.ts";

type Store = typeof json;
function impl(): Store {
  if (process.env.DATABASE_URL) return pg as unknown as Store;
  // The file store keeps data on one machine's disk; hosted servers lose it on every deploy.
  if (process.env.NODE_ENV === "production" && process.env.NJIRA_ALLOW_FILE_STORE !== "true") {
    throw new Error("DATABASE_URL must be set in production (or NJIRA_ALLOW_FILE_STORE=true for a local test).");
  }
  return json;
}

export const findUserById: Store["findUserById"] = (...a) => impl().findUserById(...a);
export const findOrCreateUserByPhone: Store["findOrCreateUserByPhone"] = (...a) => impl().findOrCreateUserByPhone(...a);
export const getOtp: Store["getOtp"] = (...a) => impl().getOtp(...a);
export const putOtp: Store["putOtp"] = (...a) => impl().putOtp(...a);
export const bumpOtpAttempts: Store["bumpOtpAttempts"] = (...a) => impl().bumpOtpAttempts(...a);
export const deleteOtp: Store["deleteOtp"] = (...a) => impl().deleteOtp(...a);
export const getCarrier: Store["getCarrier"] = (...a) => impl().getCarrier(...a);
export const upsertCarrier: Store["upsertCarrier"] = (...a) => impl().upsertCarrier(...a);
export const listParcels: Store["listParcels"] = (...a) => impl().listParcels(...a);
export const getParcel: Store["getParcel"] = (...a) => impl().getParcel(...a);
export const getParcelByTrackingCode: Store["getParcelByTrackingCode"] = (...a) => impl().getParcelByTrackingCode(...a);
export const createParcel: Store["createParcel"] = (...a) => impl().createParcel(...a);
export const updateParcelStatus: Store["updateParcelStatus"] = (...a) => impl().updateParcelStatus(...a);
export const recordDelivery: Store["recordDelivery"] = (...a) => impl().recordDelivery(...a);
export const listTrips: Store["listTrips"] = (...a) => impl().listTrips(...a);
export const getTrip: Store["getTrip"] = (...a) => impl().getTrip(...a);
export const createTrip: Store["createTrip"] = (...a) => impl().createTrip(...a);
export const listTripParcels: Store["listTripParcels"] = (...a) => impl().listTripParcels(...a);
export const listUnassignedParcels: Store["listUnassignedParcels"] = (...a) => impl().listUnassignedParcels(...a);
export const assignToTrip: Store["assignToTrip"] = (...a) => impl().assignToTrip(...a);
export const removeFromTrip: Store["removeFromTrip"] = (...a) => impl().removeFromTrip(...a);
export const setTripStatus: Store["setTripStatus"] = (...a) => impl().setTripStatus(...a);
export const listMessages: Store["listMessages"] = (...a) => impl().listMessages(...a);
export const takeQueuedMessages: Store["takeQueuedMessages"] = (...a) => impl().takeQueuedMessages(...a);
export const markMessage: Store["markMessage"] = (...a) => impl().markMessage(...a);
export const applyDeliveryReceipt: Store["applyDeliveryReceipt"] = (...a) => impl().applyDeliveryReceipt(...a);
export const addBorderReport: Store["addBorderReport"] = (...a) => impl().addBorderReport(...a);
export const listBorderReports: Store["listBorderReports"] = (...a) => impl().listBorderReports(...a);
export const addPayment: Store["addPayment"] = (...a) => impl().addPayment(...a);
export const listPayments: Store["listPayments"] = (...a) => impl().listPayments(...a);
