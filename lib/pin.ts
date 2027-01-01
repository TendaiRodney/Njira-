import { randomInt, timingSafeEqual } from "node:crypto";

export function newDeliveryPin(): string {
  return String(randomInt(0, 10_000)).padStart(4, "0");
}

export function pinMatches(expected: string, given: string): boolean {
  const g = given.replace(/\D/g, "");
  if (g.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(g));
}
