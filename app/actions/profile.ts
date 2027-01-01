"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session.ts";
import { upsertCarrier } from "@/lib/store.ts";
import { DOCUMENT_KINDS, LANES, type ComplianceDocument, type LaneId, type Vehicle } from "@/lib/types.ts";

export type ProfileState = { error?: string };

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

export async function saveProfile(_prev: ProfileState, form: FormData): Promise<ProfileState> {
  const user = await requireUser();

  const businessName = text(form, "businessName");
  const contactName = text(form, "contactName");
  const homeBase = text(form, "homeBase");
  if (!businessName || !contactName) return { error: "Add your business name and your own name." };

  const laneIds = LANES.map((l) => l.id) as string[];
  const lanes = form.getAll("lanes").map(String).filter((l): l is LaneId => laneIds.includes(l));
  if (lanes.length === 0) return { error: "Pick at least one route you run." };

  const vehicles: Vehicle[] = [];
  for (let i = 0; i < 3; i++) {
    const registration = text(form, `vehicle.${i}.registration`).toUpperCase();
    if (!registration) continue;
    const cap = Number(text(form, `vehicle.${i}.capacityKg`));
    vehicles.push({
      registration,
      type: text(form, `vehicle.${i}.type`),
      capacityKg: Number.isFinite(cap) && cap > 0 ? Math.round(cap) : null,
    });
  }
  if (vehicles.length === 0) return { error: "Add at least one vehicle registration." };

  const documents: ComplianceDocument[] = [];
  for (const k of DOCUMENT_KINDS) {
    const number = text(form, `doc.${k.id}.number`);
    const expiresOn = text(form, `doc.${k.id}.expiresOn`);
    if (!number) continue;
    documents.push({ kind: k.id, number, expiresOn: isDate(expiresOn) ? expiresOn : null });
  }

  await upsertCarrier({ userId: user.id, businessName, contactName, homeBase, lanes, vehicles, documents });
  redirect("/dashboard");
}
