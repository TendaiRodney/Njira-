// Postgres store (Supabase in production). Same functions and shapes as store-json.ts.
// Each change that touches a parcel runs in one transaction with the messages it queues.
import postgres from "postgres";
import type {
  BorderReport, CarrierProfile, OtpRequest, OutboundMessage, Parcel, ParcelStatus, Payment, ProofOfDelivery, Trip, TripStatus, User,
} from "./types.ts";
import type { Currency } from "./money.ts";
import { messagesFor } from "./templates.ts";
import { checkMove, rank, TRIP_TO_PARCEL, type MoveCheck } from "./status.ts";
import type { SendOutcome } from "./store-json.ts";

type Sql = postgres.Sql;
type Tx = postgres.TransactionSql;
type Row = Record<string, any>;

let client: Sql | null = null;
function db(): Sql {
  // prepare:false works with Supabase's transaction pooler (port 6543) as well as direct connections.
  client ??= postgres(process.env.DATABASE_URL!, { prepare: false, max: Number(process.env.DATABASE_POOL_MAX ?? 5), idle_timeout: 20, onnotice: () => {} });
  return client;
}

/** For tests and scripts. */
export async function closeDb() {
  await client?.end();
  client = null;
}

const iso = (d: Date | string | null) => (d === null ? null : new Date(d).toISOString());
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

// ---- row mappers ---------------------------------------------------------
const toUser = (r: Row): User => ({ id: r.id, phone: r.phone, createdAt: iso(r.created_at)! });
const toOtp = (r: Row): OtpRequest => ({ phone: r.phone, codeHash: r.code_hash, expiresAt: iso(r.expires_at)!, attempts: r.attempts, createdAt: iso(r.created_at)! });
const toCarrier = (r: Row): CarrierProfile => ({
  userId: r.user_id, businessName: r.business_name, contactName: r.contact_name, homeBase: r.home_base,
  lanes: r.lanes, vehicles: r.vehicles, documents: r.documents, createdAt: iso(r.created_at)!, updatedAt: iso(r.updated_at)!,
});
const toTrip = (r: Row): Trip => ({
  id: r.id, carrierId: r.carrier_id, reference: r.reference, lane: r.lane, vehicleRegistration: r.vehicle_registration,
  driverName: r.driver_name, departureDate: r.departure_date, status: r.status, createdAt: iso(r.created_at)!,
});
const toParcel = (r: Row): Parcel => ({
  id: r.id, carrierId: r.carrier_id, trackingCode: r.tracking_code,
  sender: { name: r.sender_name, phone: r.sender_phone },
  recipient: { name: r.recipient_name, phone: r.recipient_phone, city: r.recipient_city, address: r.recipient_address },
  description: r.description, pieces: r.pieces, weightKg: num(r.weight_kg),
  declaredValue: { cents: Number(r.declared_cents), currency: r.declared_currency as Currency },
  fee: { cents: Number(r.fee_cents), currency: r.fee_currency as Currency },
  payment: r.payment, status: r.status, events: r.events, tripId: r.trip_id, deliveryPin: r.delivery_pin, pod: r.pod,
  createdAt: iso(r.created_at)!,
});
const toMessage = (r: Row): OutboundMessage => ({
  id: r.id, carrierId: r.carrier_id, parcelId: r.parcel_id, to: r.to_phone, kind: r.kind, body: r.body, template: r.template,
  status: r.status, provider: r.provider, providerMessageId: r.provider_message_id, attempts: r.attempts, error: r.error,
  createdAt: iso(r.created_at)!, sentAt: iso(r.sent_at),
});
const toReport = (r: Row): BorderReport => ({
  id: r.id, reporterId: r.reporter_id, post: r.post, direction: r.direction, waitHours: Number(r.wait_hours),
  queueKm: num(r.queue_km), note: r.note, createdAt: iso(r.created_at)!,
});
const toPayment = (r: Row): Payment => ({
  id: r.id, carrierId: r.carrier_id, parcelId: r.parcel_id, cents: Number(r.cents), currency: r.currency, method: r.method,
  reference: r.reference, settlesFee: r.settles_fee, receivedAt: iso(r.received_at)!,
});

// ---- users -------------------------------------------------------------
export async function findUserById(id: string) {
  const [r] = await db()`select * from users where id = ${id}::uuid`.catch(() => []);
  return r ? toUser(r) : null;
}

export async function findOrCreateUserByPhone(phone: string): Promise<User> {
  const [r] = await db()`
    insert into users (phone) values (${phone})
    on conflict (phone) do update set phone = excluded.phone
    returning *`;
  return toUser(r);
}

// ---- one-time codes ------------------------------------------------------
export async function getOtp(phone: string) {
  const [r] = await db()`select * from otps where phone = ${phone}`;
  return r ? toOtp(r) : null;
}

export async function putOtp(otp: OtpRequest) {
  await db().begin(async (tx) => {
    await tx`delete from otps where expires_at < now()`;
    await tx`
      insert into otps (phone, code_hash, expires_at, attempts, created_at)
      values (${otp.phone}, ${otp.codeHash}, ${otp.expiresAt}, ${otp.attempts}, ${otp.createdAt})
      on conflict (phone) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at,
        attempts = excluded.attempts, created_at = excluded.created_at`;
  });
}

export async function bumpOtpAttempts(phone: string) {
  const [r] = await db()`update otps set attempts = attempts + 1 where phone = ${phone} returning attempts`;
  return r?.attempts ?? 0;
}

export async function deleteOtp(phone: string) {
  await db()`delete from otps where phone = ${phone}`;
}

// ---- carrier profiles ----------------------------------------------------
export async function getCarrier(userId: string) {
  const [r] = await db()`select * from carriers where user_id = ${userId}::uuid`.catch(() => []);
  return r ? toCarrier(r) : null;
}

export async function upsertCarrier(p: Omit<CarrierProfile, "createdAt" | "updatedAt">): Promise<CarrierProfile> {
  const sql = db();
  const [r] = await sql`
    insert into carriers (user_id, business_name, contact_name, home_base, lanes, vehicles, documents)
    values (${p.userId}, ${p.businessName}, ${p.contactName}, ${p.homeBase}, ${p.lanes}, ${sql.json(p.vehicles)}, ${sql.json(p.documents)})
    on conflict (user_id) do update set business_name = excluded.business_name, contact_name = excluded.contact_name,
      home_base = excluded.home_base, lanes = excluded.lanes, vehicles = excluded.vehicles, documents = excluded.documents,
      updated_at = now()
    returning *`;
  return toCarrier(r);
}

// ---- parcels -------------------------------------------------------------
export async function listParcels(carrierId: string) {
  return (await db()`select * from parcels where carrier_id = ${carrierId}::uuid order by created_at desc`).map(toParcel);
}

export async function getParcel(carrierId: string, id: string) {
  const [r] = await db()`select * from parcels where id = ${id}::uuid and carrier_id = ${carrierId}::uuid`.catch(() => []);
  return r ? toParcel(r) : null;
}

export async function getParcelByTrackingCode(code: string) {
  const [r] = await db()`select * from parcels where tracking_code = ${code}`;
  return r ? toParcel(r) : null;
}

async function enqueue(tx: Tx, p: Parcel, event: ParcelStatus) {
  const [c] = await tx`select business_name from carriers where user_id = ${p.carrierId}`;
  const base = process.env.NEXT_PUBLIC_BASE_URL ?? "http://localhost:3000";
  for (const d of messagesFor(event, p, c?.business_name ?? "your carrier", base)) {
    await tx`
      insert into messages (carrier_id, parcel_id, to_phone, kind, body, template)
      values (${p.carrierId}, ${p.id}, ${d.to}, ${d.kind}, ${d.body}, ${tx.json(d.template)})`;
  }
}

/** Moves a locked parcel row to a new status and queues its messages. */
async function move(tx: Tx, p: Parcel, to: ParcelStatus, note?: string, extra: { tripId?: string | null; pod?: ProofOfDelivery } = {}) {
  p.status = to;
  p.events = [...p.events, { status: to, at: new Date().toISOString(), ...(note ? { note } : {}) }];
  if (extra.tripId !== undefined) p.tripId = extra.tripId;
  if (extra.pod) p.pod = extra.pod;
  await tx`
    update parcels set status = ${to}, events = ${tx.json(p.events)}, trip_id = ${p.tripId},
      pod = ${p.pod ? tx.json(p.pod) : null}
    where id = ${p.id}`;
  await enqueue(tx, p, to);
}

export async function createParcel(
  input: Omit<Parcel, "id" | "trackingCode" | "status" | "events" | "createdAt" | "tripId" | "pod">,
  makeCode: () => string,
): Promise<Parcel> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db().begin(async (tx) => {
        const now = new Date().toISOString();
        const events = [{ status: "received", at: now }];
        const [r] = await tx`
          insert into parcels (carrier_id, tracking_code, sender_name, sender_phone, recipient_name, recipient_phone,
            recipient_city, recipient_address, description, pieces, weight_kg, declared_cents, declared_currency,
            fee_cents, fee_currency, payment, events, delivery_pin, created_at)
          values (${input.carrierId}, ${makeCode()}, ${input.sender.name}, ${input.sender.phone}, ${input.recipient.name},
            ${input.recipient.phone}, ${input.recipient.city}, ${input.recipient.address}, ${input.description}, ${input.pieces},
            ${input.weightKg}, ${input.declaredValue.cents}, ${input.declaredValue.currency}, ${input.fee.cents},
            ${input.fee.currency}, ${input.payment}, ${tx.json(events)}, ${input.deliveryPin}, ${now})
          returning *`;
        const parcel = toParcel(r);
        await enqueue(tx, parcel, "received");
        return parcel;
      });
    } catch (e) {
      // Tracking code already taken: try another one.
      if ((e as { code?: string; constraint_name?: string }).code === "23505" && attempt < 5) continue;
      throw e;
    }
  }
}

async function lockParcel(tx: Tx, carrierId: string, parcelId: string) {
  const [r] = await tx`select * from parcels where id = ${parcelId}::uuid and carrier_id = ${carrierId}::uuid for update`.catch(() => []);
  return r ? toParcel(r) : null;
}

export async function updateParcelStatus(carrierId: string, parcelId: string, to: ParcelStatus, note?: string): Promise<MoveCheck> {
  return db().begin(async (tx) => {
    const p = await lockParcel(tx, carrierId, parcelId);
    if (!p) return { ok: false, reason: "Parcel not found." } as MoveCheck;
    const check = checkMove(p.status, to);
    if (check.ok) await move(tx, p, to, note);
    return check;
  });
}

export async function recordDelivery(carrierId: string, parcelId: string, pod: ProofOfDelivery): Promise<MoveCheck> {
  return db().begin(async (tx) => {
    const p = await lockParcel(tx, carrierId, parcelId);
    if (!p) return { ok: false, reason: "Parcel not found." } as MoveCheck;
    if (p.status === "delivered") return { ok: false, reason: "This parcel has already been delivered." } as MoveCheck;
    await move(tx, p, "delivered", `Received by ${pod.receivedBy}`, { pod });
    return { ok: true } as MoveCheck;
  });
}

// ---- trips ---------------------------------------------------------------
export async function listTrips(carrierId: string) {
  const rows = await db()`
    select t.*, (select count(*) from parcels p where p.trip_id = t.id)::int as parcel_count
    from trips t where t.carrier_id = ${carrierId}::uuid
    order by t.departure_date desc, t.created_at desc`;
  return rows.map((r) => ({ ...toTrip(r), parcelCount: r.parcel_count as number }));
}

export async function getTrip(carrierId: string, id: string) {
  const [r] = await db()`select * from trips where id = ${id}::uuid and carrier_id = ${carrierId}::uuid`.catch(() => []);
  return r ? toTrip(r) : null;
}

export async function createTrip(input: Omit<Trip, "id" | "status" | "createdAt">): Promise<Trip> {
  const [r] = await db()`
    insert into trips (carrier_id, reference, lane, vehicle_registration, driver_name, departure_date)
    values (${input.carrierId}, ${input.reference}, ${input.lane}, ${input.vehicleRegistration}, ${input.driverName}, ${input.departureDate})
    returning *`;
  return toTrip(r);
}

export async function listTripParcels(carrierId: string, tripId: string) {
  return (await db()`
    select * from parcels where carrier_id = ${carrierId}::uuid and trip_id = ${tripId}::uuid
    order by recipient_city, created_at`.catch(() => [])).map(toParcel);
}

export async function listUnassignedParcels(carrierId: string) {
  return (await db()`
    select * from parcels where carrier_id = ${carrierId}::uuid and trip_id is null and status = 'received'
    order by created_at`).map(toParcel);
}

export async function assignToTrip(carrierId: string, tripId: string, parcelIds: string[]): Promise<number> {
  if (parcelIds.length === 0) return 0;
  return db().begin(async (tx) => {
    const [trip] = await tx`select * from trips where id = ${tripId}::uuid and carrier_id = ${carrierId}::uuid`.catch(() => []);
    if (!trip) return 0;
    const rows = await tx`
      select * from parcels where carrier_id = ${carrierId}::uuid and id = any(${parcelIds}::uuid[])
        and trip_id is null and status = 'received'
      for update`.catch(() => []);
    for (const r of rows) await move(tx, toParcel(r), "loaded", `Loaded on ${trip.reference}`, { tripId });
    return rows.length;
  });
}

export async function removeFromTrip(carrierId: string, parcelId: string): Promise<boolean> {
  return db().begin(async (tx) => {
    const p = await lockParcel(tx, carrierId, parcelId);
    if (!p || !p.tripId || p.status !== "loaded") return false;
    const [trip] = await tx`select status from trips where id = ${p.tripId}`;
    if (!trip || trip.status !== "loading") return false;
    const events = p.events.filter((e) => e.status !== "loaded");
    await tx`update parcels set trip_id = null, status = 'received', events = ${tx.json(events)} where id = ${p.id}`;
    return true;
  });
}

export async function setTripStatus(carrierId: string, tripId: string, status: TripStatus): Promise<number> {
  return db().begin(async (tx) => {
    const [trip] = await tx`
      update trips set status = ${status} where id = ${tripId}::uuid and carrier_id = ${carrierId}::uuid returning id`.catch(() => []);
    if (!trip) return 0;
    const target = TRIP_TO_PARCEL[status];
    const rows = await tx`select * from parcels where trip_id = ${tripId}::uuid and status <> 'delivered' for update`;
    let n = 0;
    for (const r of rows) {
      const p = toParcel(r);
      if (rank(p.status) >= rank(target)) continue;
      await move(tx, p, target);
      n++;
    }
    return n;
  });
}

// ---- outbound messages ---------------------------------------------------
export async function listMessages(carrierId: string, limit = 100) {
  return (await db()`select * from messages where carrier_id = ${carrierId}::uuid order by created_at desc limit ${limit}`).map(toMessage);
}

export async function takeQueuedMessages(limit = 50) {
  return (await db()`select * from messages where status = 'queued' order by created_at limit ${limit}`).map(toMessage);
}

const MAX_ATTEMPTS = 5;

export async function markMessage(id: string, result: SendOutcome) {
  const sql = db();
  if (result.ok) {
    await sql`
      update messages set provider = ${result.provider}, attempts = attempts + 1, status = 'sent', sent_at = now(),
        provider_message_id = ${result.providerMessageId ?? null}, error = null
      where id = ${id}`;
  } else {
    await sql`
      update messages set provider = ${result.provider}, attempts = attempts + 1, error = ${result.error},
        status = case when ${Boolean(result.retry)} and attempts + 1 < ${MAX_ATTEMPTS} then 'queued' else 'failed' end
      where id = ${id}`;
  }
}

export async function applyDeliveryReceipt(providerMessageId: string, status: "sent" | "delivered" | "read" | "failed", error?: string) {
  const sql = db();
  const [r] =
    status === "failed"
      ? await sql`
          update messages set status = case when status in ('delivered','read') then status else 'failed' end,
            error = case when status in ('delivered','read') then error else ${error ?? "Not delivered"} end
          where provider_message_id = ${providerMessageId} returning id`
      : await sql`
          update messages set status = case
              when status = 'failed' then status
              when array_position(array['queued','sent','delivered','read'], status) < array_position(array['queued','sent','delivered','read'], ${status}) then ${status}
              else status end
          where provider_message_id = ${providerMessageId} returning id`;
  return Boolean(r);
}

// ---- border reports ------------------------------------------------------
export async function addBorderReport(input: Omit<BorderReport, "id" | "createdAt">) {
  const sql = db();
  const [r] = await sql`
    insert into border_reports (reporter_id, post, direction, wait_hours, queue_km, note)
    values (${input.reporterId}, ${input.post}, ${input.direction}, ${input.waitHours}, ${input.queueKm}, ${input.note})
    returning *`;
  await sql`delete from border_reports where created_at < now() - interval '7 days'`;
  return toReport(r);
}

export async function listBorderReports(post: string, sinceMs = 24 * 3600_000) {
  return (await db()`
    select * from border_reports where post = ${post} and created_at >= now() - make_interval(secs => ${sinceMs / 1000})
    order by created_at desc`).map(toReport);
}

// ---- payments ------------------------------------------------------------
export async function addPayment(input: Omit<Payment, "id" | "receivedAt">): Promise<Payment | null> {
  const [r] = await db()`
    insert into payments (carrier_id, parcel_id, cents, currency, method, reference, settles_fee)
    select ${input.carrierId}, id, ${input.cents}, ${input.currency}, ${input.method}, ${input.reference}, ${input.settlesFee}
    from parcels where id = ${input.parcelId}::uuid and carrier_id = ${input.carrierId}::uuid
    returning *`.catch(() => []);
  return r ? toPayment(r) : null;
}

export async function listPayments(carrierId: string, parcelId?: string) {
  const sql = db();
  const rows = parcelId
    ? await sql`select * from payments where carrier_id = ${carrierId}::uuid and parcel_id = ${parcelId}::uuid order by received_at desc`.catch(() => [])
    : await sql`select * from payments where carrier_id = ${carrierId}::uuid order by received_at desc`;
  return rows.map(toPayment);
}
