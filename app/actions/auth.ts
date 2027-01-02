"use server";

import { redirect } from "next/navigation";
import { normalizePhone, type Country } from "@/lib/phone.ts";
import { newOtp } from "@/lib/codes.ts";
import { hashOtp } from "@/lib/token.ts";
import { bumpOtpAttempts, deleteOtp, findOrCreateUserByPhone, getOtp, putOtp } from "@/lib/store.ts";
import { endSession, secret, startSession } from "@/lib/session.ts";
import { sender } from "@/lib/messaging.ts";

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_AFTER_MS = 30 * 1000;
const MAX_ATTEMPTS = 5;

export type LoginState = {
  step: "phone" | "code";
  phone?: string; // E.164
  error?: string;
  devCode?: string; // shown on screen only while OTP_DEV_MODE is on
};

function devMode() {
  return process.env.OTP_DEV_MODE === "true" || process.env.NODE_ENV !== "production";
}

export async function requestCode(prev: LoginState, form: FormData): Promise<LoginState> {
  const country = (form.get("country") === "ZA" ? "ZA" : "ZW") as Country;
  const parsed = normalizePhone(String(form.get("phone") ?? ""), country);
  if (!parsed.ok) return { step: "phone", error: parsed.error };

  const existing = await getOtp(parsed.e164);
  if (existing && Date.now() - new Date(existing.createdAt).getTime() < RESEND_AFTER_MS) {
    return {
      step: "code",
      phone: parsed.e164,
      devCode: prev.phone === parsed.e164 ? prev.devCode : undefined,
      error: "A code was sent less than 30 seconds ago. Use that one or wait a moment.",
    };
  }

  const code = newOtp();
  await putOtp({
    phone: parsed.e164,
    codeHash: hashOtp(parsed.e164, code, secret()),
    expiresAt: new Date(Date.now() + OTP_TTL_MS).toISOString(),
    attempts: 0,
    createdAt: new Date().toISOString(),
  });

  const sent = await sender().sendLoginCode(parsed.e164, code).catch(() => false);
  if (sent) return { step: "code", phone: parsed.e164 };
  if (devMode()) return { step: "code", phone: parsed.e164, devCode: code };
  return { step: "phone", error: "We couldn't send a code to that number on WhatsApp. Check the number has WhatsApp and try again." };
}

export async function verifyCode(prev: LoginState, form: FormData): Promise<LoginState> {
  const phone = String(form.get("phone") ?? "");
  const code = String(form.get("code") ?? "").replace(/\D/g, "");
  const again = { step: "code" as const, phone, devCode: prev.devCode };

  const otp = await getOtp(phone);
  if (!otp || new Date(otp.expiresAt) < new Date()) {
    return { step: "phone", error: "That code has expired. Ask for a new one." };
  }
  if (otp.attempts >= MAX_ATTEMPTS) {
    await deleteOtp(phone);
    return { step: "phone", error: "Too many wrong codes. Ask for a new one." };
  }
  if (otp.codeHash !== hashOtp(phone, code, secret())) {
    const attempts = await bumpOtpAttempts(phone);
    return { ...again, error: `Wrong code. ${Math.max(0, MAX_ATTEMPTS - attempts)} tries left.` };
  }

  await deleteOtp(phone);
  const user = await findOrCreateUserByPhone(phone);
  await startSession(user.id);
  redirect("/dashboard");
}

export async function signOut() {
  await endSession();
  redirect("/login");
}

/** Single entry point for the two-step sign-in form. */
export async function loginStep(prev: LoginState, form: FormData): Promise<LoginState> {
  return form.get("intent") === "verify" ? verifyCode(prev, form) : requestCode(prev, form);
}
