// Mock backend: a single JSON file on disk. Every function is async and the
// shapes match supabase/schema.sql, so this module can be swapped for a
// Supabase-backed one without touching pages or actions.
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type {
  BorderReport, CarrierProfile, OtpRequest, OutboundMessage, Parcel, ParcelStatus, Payment, ProofOfDelivery, Trip, TripStatus, User,
} from "./types.ts";
import { messagesFor } from "./templates.ts";
import { checkMove, rank, TRIP_TO_PARCEL, type MoveCheck } from "./status.ts";

type Db = {
  users: User[];
  otps: OtpRequest[];
  carriers: CarrierProfile[];
  parcels: Parcel[];
  trips: Trip[];
  messages: OutboundMessage[];
  borderReports: BorderReport[];
  payments: Payment[];
};

const EMPTY: Db = { users: [], otps: [], carriers: [], parcels: [], trips: [], messages: [], borderReports: [], payments: [] };

function dataFile(): string {
  return process.env.NJIRA_DATA_FILE ?? path.join(/* turbopackIgnore: true */ process.cwd(), "data", "db.json");
}

async function load(): Promise<Db> {
  try {
    const db: Db = { ...structuredClone(EMPTY), ...JSON.parse(await fs.readFile(dataFile(), "utf8")) };
    // Fill fields added after the first slice so older test data keeps working.
    for (const p of db.parcels) {
      p.tripId ??= null;
      p.pod ??= null;
      p.deliveryPin ??= "";
    }
    for (const m of db.messages) {
      m.template ??= null;
      m.providerMessageId ??= null;
      m.attempts ??= 0;
    }
    return db;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return structuredClone(EMPTY);
    throw e;
  }
}

async function save(db: Db): Promise<void> {
  const file = dataFile();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db, null, 2));
  await fs.rename(tmp, file);
}

// Serialise read-modify-write cycles within this process.
let queue: Promise<unknown> = Promise.resolve();
function mutate<T>(fn: (db: Db) => T | Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const db = await load();
    const result = await fn(db);
    await save(db);
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

async function read<T>(fn: (db: Db) => T): Promise<T> {
  await queue;
  return fn(await load());
}

// ---- users -------------------------------------------------------------
export function findUserById(id: string) {
  return read((db) => db.users.find((u) => u.id === id) ?? null);
}

export function findOrCreateUserByPhone(phone: string): Promise<User> {
  return mutate((db) => {
    let user = db.users.find((u) => u.phone === phone);
    if (!user) {
      user = { id: randomUUID(), phone, createdAt: new Date().toISOString() };
      db.users.push(user);
    }
    return user;
  });
}

// ---- one-time codes ------------------------------------------------------
export function getOtp(phone: string) {
  return read((db) => db.otps.find((o) => o.phone === phone) ?? null);
}

export function putOtp(otp: OtpRequest) {
  return mutate((db) => {
    db.otps = db.otps.filter((o) => o.phone !== otp.phone && new Date(o.expiresAt) > new Date());
    db.otps.push(otp);
  });
}

export function bumpOtpAttempts(phone: string) {
  return mutate((db) => {
    const o = db.otps.find((x) => x.phone === phone);
    if (o) o.attempts += 1;
    return o?.attempts ?? 0;
  });
}

export function deleteOtp(phone: string) {
  return mutate((db) => {
    db.otps = db.otps.filter((o) => o.phone !== phone);
  });
}

// ---- carrier profiles ----------------------------------------------------
export function getCarrier(userId: string) {
  return read((db) => db.carriers.find((c) => c.userId === userId) ?? null);
}

export function upsertCarrier(profile: Omit<CarrierProfile, "createdAt" | "updatedAt">): Promise<CarrierProfile> {
  return mutate((db) => {
    const now = new Date().toISOString();
    const i = db.carriers.findIndex((c) => c.userId === profile.userId);
    const saved: CarrierProfile = { ...profile, createdAt: i >= 0 ? db.carriers[i].createdAt : now, updatedAt: now };
    if (i >= 0) db.carriers[i] = saved;
    else db.carriers.push(saved);
    return saved;
  });
}

// ---- parcels -------------------------------------------------------------
export function listParcels(carrierId: string) {
  return read((db) =>
    db.parcels.filter((p) => p.carrierId === carrierId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  );
}

export function getParcel(carrierId: string, id: string) {
  return read((db) => db.parcels.find((p) => p.id === id && p.carrierId === carrierId) ?? null);
}

export function getParcelByTrackingCode(code: string) {
  return read((db) => db.parcels.find((p) => p.trackingCode === code) ?? null);
}

export function createParcel(
  input: Omit<Parcel, "id" | "trackingCode" | "status" | "events" | "createdAt" | "tripId" | "pod">,
  makeCode: () => string,
): Promise<Parcel> {
  return mutate((db) => {
    let trackingCode = makeCode();
    while (db.parcels.some((p) => p.trackingCode === trackingCode)) trackingCode = makeCode();
    const now = new Date().toISOString();
    const parcel: Parcel = {
      ...input,
      id: randomUUID(),
      trackingCode,
      status: "received",
      events: [{ status: "received", at: now }],
      tripId: null,
      pod: null,
      createdAt: now,
    };
    db.parcels.push(parcel);
    enqueue(db, parcel, "received");
    return parcel;
  });
}

// Queues the WhatsApp/SMS messages for a parcel event in the same write as the event,
// so a message is never lost or sent for a change that didn't happen.
function enqueue(db: Db, p: Parcel, event: ParcelStatus) {
  const carrier = db.carriers.find((c) => c.userId === p.carrierId);
  const base = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
  for (const d of messagesFor(event, p, carrier?.businessName ?? "your carrier", base)) {
    db.messages.push({
      id: randomUUID(), carrierId: p.carrierId, parcelId: p.id, to: d.to, kind: d.kind, body: d.body, template: d.template,
      status: "queued", provider: null, providerMessageId: null, attempts: 0, error: null,
      createdAt: new Date().toISOString(), sentAt: null,
    });
  }
}

function move(db: Db, p: Parcel, to: ParcelStatus, note?: string) {
  p.status = to;
  p.events.push({ status: to, at: new Date().toISOString(), ...(note ? { note } : {}) });
  enqueue(db, p, to);
}

export function updateParcelStatus(carrierId: string, parcelId: string, to: ParcelStatus, note?: string): Promise<MoveCheck> {
  return mutate((db) => {
    const p = db.parcels.find((x) => x.id === parcelId && x.carrierId === carrierId);
    if (!p) return { ok: false, reason: "Parcel not found." } as MoveCheck;
    const check = checkMove(p.status, to);
    if (check.ok) move(db, p, to, note);
    return check;
  });
}

export function recordDelivery(carrierId: string, parcelId: string, pod: ProofOfDelivery): Promise<MoveCheck> {
  return mutate((db) => {
    const p = db.parcels.find((x) => x.id === parcelId && x.carrierId === carrierId);
    if (!p) return { ok: false, reason: "Parcel not found." } as MoveCheck;
    if (p.status === "delivered") return { ok: false, reason: "This parcel has already been delivered." } as MoveCheck;
    p.pod = pod;
    move(db, p, "delivered", `Received by ${pod.receivedBy}`);
    return { ok: true } as MoveCheck;
  });
}

// ---- trips ---------------------------------------------------------------
export function listTrips(carrierId: string) {
  return read((db) =>
    db.trips
      .filter((t) => t.carrierId === carrierId)
      .sort((a, b) => b.departureDate.localeCompare(a.departureDate) || b.createdAt.localeCompare(a.createdAt))
      .map((t) => ({ ...t, parcelCount: db.parcels.filter((p) => p.tripId === t.id).length })),
  );
}

export function getTrip(carrierId: string, id: string) {
  return read((db) => db.trips.find((t) => t.id === id && t.carrierId === carrierId) ?? null);
}

export function createTrip(input: Omit<Trip, "id" | "status" | "createdAt">): Promise<Trip> {
  return mutate((db) => {
    const trip: Trip = { ...input, id: randomUUID(), status: "loading", createdAt: new Date().toISOString() };
    db.trips.push(trip);
    return trip;
  });
}

export function listTripParcels(carrierId: string, tripId: string) {
  return read((db) =>
    db.parcels
      .filter((p) => p.carrierId === carrierId && p.tripId === tripId)
      .sort((a, b) => a.recipient.city.localeCompare(b.recipient.city) || a.createdAt.localeCompare(b.createdAt)),
  );
}

/** Parcels taken in but not yet put on any trip. */
export function listUnassignedParcels(carrierId: string) {
  return read((db) =>
    db.parcels
      .filter((p) => p.carrierId === carrierId && p.tripId === null && p.status === "received")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  );
}

/** Puts parcels on a trip and marks them loaded. Returns how many were added. */
export function assignToTrip(carrierId: string, tripId: string, parcelIds: string[]): Promise<number> {
  return mutate((db) => {
    const trip = db.trips.find((t) => t.id === tripId && t.carrierId === carrierId);
    if (!trip) return 0;
    let n = 0;
    for (const p of db.parcels) {
      if (p.carrierId !== carrierId || !parcelIds.includes(p.id) || p.tripId !== null || p.status !== "received") continue;
      p.tripId = tripId;
      move(db, p, "loaded", `Loaded on ${trip.reference}`);
      n++;
    }
    return n;
  });
}

/** Takes a parcel off a trip before departure (a loading mistake). */
export function removeFromTrip(carrierId: string, parcelId: string): Promise<boolean> {
  return mutate((db) => {
    const p = db.parcels.find((x) => x.id === parcelId && x.carrierId === carrierId);
    const trip = p && db.trips.find((t) => t.id === p.tripId);
    if (!p || !trip || trip.status !== "loading" || p.status !== "loaded") return false;
    p.tripId = null;
    p.status = "received";
    p.events = p.events.filter((e) => e.status !== "loaded");
    return true;
  });
}

/** Moves the trip to a new stage and brings every parcel on it up to the matching status. */
export function setTripStatus(carrierId: string, tripId: string, status: TripStatus): Promise<number> {
  return mutate((db) => {
    const trip = db.trips.find((t) => t.id === tripId && t.carrierId === carrierId);
    if (!trip) return 0;
    trip.status = status;
    const target = TRIP_TO_PARCEL[status];
    let n = 0;
    for (const p of db.parcels) {
      if (p.tripId !== tripId || p.status === "delivered" || rank(p.status) >= rank(target)) continue;
      move(db, p, target);
      n++;
    }
    return n;
  });
}

// ---- outbound messages ---------------------------------------------------
export function listMessages(carrierId: string, limit = 100) {
  return read((db) => db.messages.filter((m) => m.carrierId === carrierId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit));
}

export function takeQueuedMessages(limit = 50) {
  return read((db) => db.messages.filter((m) => m.status === "queued").slice(0, limit));
}

export type SendOutcome =
  | { ok: true; provider: string; providerMessageId?: string }
  | { ok: false; provider: string; error: string; retry?: boolean };

const MAX_ATTEMPTS = 5;

export function markMessage(id: string, result: SendOutcome) {
  return mutate((db) => {
    const m = db.messages.find((x) => x.id === id);
    if (!m) return;
    m.provider = result.provider;
    m.attempts = (m.attempts ?? 0) + 1;
    if (result.ok) {
      m.status = "sent";
      m.sentAt = new Date().toISOString();
      m.providerMessageId = result.providerMessageId ?? null;
      m.error = null;
    } else {
      m.error = result.error;
      // Network trouble or a provider outage: leave it queued for the next run.
      m.status = result.retry && m.attempts < MAX_ATTEMPTS ? "queued" : "failed";
    }
  });
}

const STATUS_RANK = { queued: 0, sent: 1, delivered: 2, read: 3, failed: 4 } as const;

/** Applies a delivery receipt from the provider. Receipts can arrive late, twice or out of order. */
export function applyDeliveryReceipt(providerMessageId: string, status: "sent" | "delivered" | "read" | "failed", error?: string) {
  return mutate((db) => {
    const m = db.messages.find((x) => x.providerMessageId === providerMessageId);
    if (!m) return false;
    if (status === "failed") {
      if (m.status !== "read" && m.status !== "delivered") {
        m.status = "failed";
        m.error = error ?? "Not delivered";
      }
    } else if (m.status !== "failed" && STATUS_RANK[status] > STATUS_RANK[m.status]) {
      m.status = status;
    }
    return true;
  });
}

// ---- border reports (shared by all carriers) -----------------------------
export function addBorderReport(input: Omit<BorderReport, "id" | "createdAt">) {
  return mutate((db) => {
    const r: BorderReport = { ...input, id: randomUUID(), createdAt: new Date().toISOString() };
    db.borderReports.push(r);
    // Keep a week of reports.
    const cutoff = Date.now() - 7 * 24 * 3600_000;
    db.borderReports = db.borderReports.filter((x) => new Date(x.createdAt).getTime() >= cutoff);
    return r;
  });
}

export function listBorderReports(post: string, sinceMs = 24 * 3600_000) {
  return read((db) =>
    db.borderReports
      .filter((r) => r.post === post && Date.now() - new Date(r.createdAt).getTime() <= sinceMs)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  );
}

// ---- payments ------------------------------------------------------------
export function addPayment(input: Omit<Payment, "id" | "receivedAt">): Promise<Payment | null> {
  return mutate((db) => {
    if (!db.parcels.some((p) => p.id === input.parcelId && p.carrierId === input.carrierId)) return null;
    const pay: Payment = { ...input, id: randomUUID(), receivedAt: new Date().toISOString() };
    db.payments.push(pay);
    return pay;
  });
}

export function listPayments(carrierId: string, parcelId?: string) {
  return read((db) =>
    db.payments
      .filter((p) => p.carrierId === carrierId && (!parcelId || p.parcelId === parcelId))
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)),
  );
}
