import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signToken, verifyToken } from "./token.ts";
import { findUserById, getCarrier } from "./store.ts";

const COOKIE = "njira_session";
const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

export function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set in production.");
  return "dev-only-secret-do-not-use-in-production";
}

export async function startSession(uid: string) {
  const exp = Date.now() + THIRTY_DAYS;
  (await cookies()).set(COOKIE, signToken({ uid, exp }, secret()), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(exp),
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentUser() {
  const payload = verifyToken((await cookies()).get(COOKIE)?.value, secret());
  return payload ? findUserById(payload.uid) : null;
}

export async function requireUser() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}

/** Signed in and has finished the carrier profile. */
export async function requireCarrier() {
  const user = await requireUser();
  const carrier = await getCarrier(user.id);
  if (!carrier) redirect("/onboarding");
  return { user, carrier };
}
