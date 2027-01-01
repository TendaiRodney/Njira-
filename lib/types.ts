import type { Currency } from "./money.ts";

export type User = {
  id: string;
  phone: string; // E.164
  createdAt: string;
};

export type OtpRequest = {
  phone: string;
  codeHash: string;
  expiresAt: string;
  attempts: number;
  createdAt: string;
};

export const LANES = [
  { id: "JNB-BYO", label: "Johannesburg ⇄ Bulawayo" },
  { id: "JNB-HRE", label: "Johannesburg ⇄ Harare" },
  { id: "JNB-GWE", label: "Johannesburg ⇄ Gweru" },
  { id: "JNB-MUT", label: "Johannesburg ⇄ Mutare" },
  { id: "JNB-MSV", label: "Johannesburg ⇄ Masvingo" },
] as const;
export type LaneId = (typeof LANES)[number]["id"];

export const VEHICLE_TYPES = ["Bakkie", "Quantum / minibus with trailer", "Rigid truck", "Truck and trailer", "Bus with trailer"] as const;

// Documents a carrier needs to run legally on the corridor.
export const DOCUMENT_KINDS = [
  { id: "operator_licence", label: "Operator licence (Zimbabwe)" },
  { id: "route_authority", label: "Route authority" },
  { id: "cross_border_permit", label: "Cross-border permit (C-BRTA / SADC)" },
  { id: "roadworthy", label: "Roadworthy / fitness certificate" },
  { id: "comesa_yellow_card", label: "COMESA Yellow Card insurance" },
  { id: "drivers_licence", label: "Driver's licence / PrDP" },
] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number]["id"];

export type Vehicle = { registration: string; type: string; capacityKg: number | null };
export type ComplianceDocument = { kind: DocumentKind; number: string; expiresOn: string | null };

export type CarrierProfile = {
  userId: string;
  businessName: string;
  contactName: string;
  homeBase: string;
  lanes: LaneId[];
  vehicles: Vehicle[];
  documents: ComplianceDocument[];
  createdAt: string;
  updatedAt: string;
};

export const PARCEL_STATUSES = [
  { id: "received", label: "Received by carrier" },
  { id: "loaded", label: "Loaded for departure" },
  { id: "at_border", label: "At the border" },
  { id: "cleared", label: "Cleared customs" },
  { id: "out_for_delivery", label: "Out for delivery" },
  { id: "delivered", label: "Delivered" },
] as const;
export type ParcelStatus = (typeof PARCEL_STATUSES)[number]["id"];

export type ParcelEvent = { status: ParcelStatus; at: string; note?: string };

export type Parcel = {
  id: string;
  carrierId: string; // User.id of the carrier
  trackingCode: string;
  sender: { name: string; phone: string };
  recipient: { name: string; phone: string; city: string; address: string };
  description: string;
  pieces: number;
  weightKg: number | null;
  declaredValue: { cents: number; currency: Currency };
  fee: { cents: number; currency: Currency };
  payment: "paid" | "collect"; // paid at intake, or collect on delivery
  status: ParcelStatus;
  events: ParcelEvent[];
  tripId: string | null;
  /** Four-digit code the sender passes to the recipient; checked at hand-over. */
  deliveryPin: string;
  pod: ProofOfDelivery | null;
  createdAt: string;
};

export type ProofOfDelivery = {
  receivedBy: string;
  at: string;
  pinVerified: boolean;
  photo: string | null; // file name under data/uploads
  cashCollected: boolean | null; // null when the fee was already paid
};

export const TRIP_STATUSES = [
  { id: "loading", label: "Loading" },
  { id: "departed", label: "On the road" },
  { id: "at_border", label: "At Beitbridge" },
  { id: "cleared", label: "Cleared customs" },
  { id: "arrived", label: "Arrived, delivering" },
] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number]["id"];

export type Trip = {
  id: string;
  carrierId: string;
  reference: string; // e.g. TRP-0107-ACH2231
  lane: LaneId;
  vehicleRegistration: string;
  driverName: string;
  departureDate: string; // YYYY-MM-DD
  status: TripStatus;
  createdAt: string;
};

export function tripStatusLabel(s: TripStatus): string {
  return TRIP_STATUSES.find((x) => x.id === s)?.label ?? s;
}

export function laneLabel(id: string): string {
  return LANES.find((l) => l.id === id)?.label ?? id;
}

export function statusLabel(s: ParcelStatus): string {
  return PARCEL_STATUSES.find((x) => x.id === s)?.label ?? s;
}
