// Mock backend: a single JSON file on disk. Every function is async and the
// shapes match supabase/schema.sql, so this module can be swapped for a
// Supabase-backed one without touching pages or actions.
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { CarrierProfile, OtpRequest, Parcel, User } from "./types.ts";

type Db = {
  users: User[];
  otps: OtpRequest[];
  carriers: CarrierProfile[];
  parcels: Parcel[];
};

const EMPTY: Db = { users: [], otps: [], carriers: [], parcels: [] };

function dataFile(): string {
  return process.env.NJIRA_DATA_FILE ?? path.join(/* turbopackIgnore: true */ process.cwd(), "data", "db.json");
}

async function load(): Promise<Db> {
  try {
    return { ...EMPTY, ...JSON.parse(await fs.readFile(dataFile(), "utf8")) };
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
  input: Omit<Parcel, "id" | "trackingCode" | "status" | "events" | "createdAt">,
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
      createdAt: now,
    };
    db.parcels.push(parcel);
    return parcel;
  });
}
