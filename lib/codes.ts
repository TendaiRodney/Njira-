import { randomInt } from "node:crypto";

// No 0/O, 1/I/L or 5/S, so codes survive being read aloud or handwritten.
const ALPHABET = "2346789ABCDEFGHJKMNPQRTUVWXYZ";

/** Tracking code printed on each parcel label, e.g. NJ-7KQ4XM. */
export function newTrackingCode(): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `NJ-${s}`;
}

export function normalizeTrackingCode(input: string): string {
  const s = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = s.startsWith("NJ") ? s.slice(2) : s;
  return `NJ-${body}`;
}

export function isTrackingCode(code: string): boolean {
  return new RegExp(`^NJ-[${ALPHABET}]{6}$`).test(code);
}

/** Six-digit one-time sign-in code. */
export function newOtp(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}
