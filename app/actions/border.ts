"use server";

import { revalidatePath } from "next/cache";
import { requireCarrier } from "@/lib/session.ts";
import { addBorderReport } from "@/lib/store.ts";
import { DIRECTIONS, type Direction } from "@/lib/types.ts";

export type BorderFormState = { error?: string; saved?: number };

export async function reportBorderAction(_prev: BorderFormState, form: FormData): Promise<BorderFormState> {
  const { user } = await requireCarrier();
  const direction = String(form.get("direction") ?? "");
  if (!DIRECTIONS.some((d) => d.id === direction)) return { error: "Pick which way you are crossing." };
  const waitHours = Number(String(form.get("waitHours") ?? "").replace(",", "."));
  if (!(waitHours >= 0 && waitHours <= 120)) return { error: "Wait time should be in hours, between 0 and 120." };
  const kmRaw = String(form.get("queueKm") ?? "").trim();
  const queueKm = kmRaw ? Number(kmRaw.replace(",", ".")) : null;
  if (queueKm !== null && !(queueKm >= 0 && queueKm <= 100)) return { error: "Queue length should be in kilometres, between 0 and 100." };
  await addBorderReport({
    reporterId: user.id,
    post: "beitbridge",
    direction: direction as Direction,
    waitHours,
    queueKm,
    note: String(form.get("note") ?? "").trim().slice(0, 200),
  });
  revalidatePath("/border");
  return { saved: Date.now() };
}
