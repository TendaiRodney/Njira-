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

// ---- messages to senders and recipients ---------------------------------
export type MessageKind = "parcel_received_recipient" | "parcel_received_sender" | "parcel_progress" | "parcel_delivered_sender";
export type OutboundMessage = {
  id: string;
  carrierId: string;
  parcelId: string;
  to: string; // E.164
  kind: MessageKind;
  body: string;
  template: import("./templates.ts").TemplateRef | null;
  // queued → sent (accepted by the provider) → delivered → read, or failed at any point
  status: "queued" | "sent" | "delivered" | "read" | "failed";
  provider: string | null; // which sender handled it, e.g. "test" or "whatsapp"
  providerMessageId: string | null; // WhatsApp message id (wamid), used to match delivery receipts
  attempts: number;
  error: string | null;
  createdAt: string;
  sentAt: string | null;
};

// ---- border queue reports ------------------------------------------------
export const BORDER_POSTS = [{ id: "beitbridge", label: "Beitbridge" }] as const;
export type BorderPostId = (typeof BORDER_POSTS)[number]["id"];
export const DIRECTIONS = [
  { id: "northbound", label: "Into Zimbabwe (SA → ZW)" },
  { id: "southbound", label: "Into South Africa (ZW → SA)" },
] as const;
export type Direction = (typeof DIRECTIONS)[number]["id"];

export type BorderReport = {
  id: string;
  reporterId: string;
  post: BorderPostId;
  direction: Direction;
  waitHours: number; // how long the reporter expects (or took) to get through
  queueKm: number | null;
  note: string;
  createdAt: string;
};

// ---- payments ------------------------------------------------------------
export const PAYMENT_METHODS = [
  { id: "cash", label: "Cash" },
  { id: "ecocash", label: "EcoCash" },
  { id: "innbucks", label: "InnBucks" },
  { id: "bank", label: "Bank transfer" },
  { id: "mukuru", label: "Mukuru / remittance" },
  { id: "other", label: "Other" },
] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]["id"];

export type Payment = {
  id: string;
  carrierId: string;
  parcelId: string;
  cents: number;
  currency: import("./money.ts").Currency;
  method: PaymentMethod;
  reference: string;
  settlesFee: boolean; // true when this payment clears the fee, e.g. paid in another currency
  receivedAt: string;
};

export function methodLabel(m: string): string {
  return PAYMENT_METHODS.find((x) => x.id === m)?.label ?? m;
}
