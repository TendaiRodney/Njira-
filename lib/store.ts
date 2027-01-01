// Mock backend: a single JSON file on disk. Every function is async and the
// shapes match supabase/schema.sql, so this module can be swapped for a
// Supabase-backed one without touching pages or actions.
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { CarrierProfile, OtpRequest, Parcel, ParcelStatus, ProofOfDelivery, Trip, TripStatus, User } from "./types.ts";
import { checkMove, rank, TRIP_TO_PARCEL, type MoveCheck } from "./status.ts";

type Db = {
  users: User[];
  otps: OtpRequest[];
  carriers: CarrierProfile[];
  parcels: Parcel[];
  trips: Trip[];
};

const EMPTY: Db = { users: [], otps: [], carriers: [], parcels: [], trips: [] };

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
    return parcel;
  });
}

function move(p: Parcel, to: ParcelStatus, note?: string) {
  p.status = to;
  p.events.push({ status: to, at: new Date().toISOString(), ...(note ? { note } : {}) });
}

export function updateParcelStatus(carrierId: string, parcelId: string, to: ParcelStatus, note?: string): Promise<MoveCheck> {
  return mutate((db) => {
    const p = db.parcels.find((x) => x.id === parcelId && x.carrierId === carrierId);
    if (!p) return { ok: false, reason: "Parcel not found." } as MoveCheck;
    const check = checkMove(p.status, to);
    if (check.ok) move(p, to, note);
    return check;
  });
}

export function recordDelivery(carrierId: string, parcelId: string, pod: ProofOfDelivery): Promise<MoveCheck> {
  return mutate((db) => {
    const p = db.parcels.find((x) => x.id === parcelId && x.carrierId === carrierId);
    if (!p) return { ok: false, reason: "Parcel not found." } as MoveCheck;
    if (p.status === "delivered") return { ok: false, reason: "This parcel has already been delivered." } as MoveCheck;
    p.pod = pod;
    move(p, "delivered", `Received by ${pod.receivedBy}`);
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
      move(p, "loaded", `Loaded on ${trip.reference}`);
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
      move(p, target);
      n++;
    }
    return n;
  });
}
