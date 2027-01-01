import type { Parcel, Payment } from "./types.ts";

export type PaymentStatus = "paid" | "part_paid" | "unpaid";

/** Payments in the fee's currency count toward it; a payment marked settlesFee clears it outright. */
export function paymentStatus(parcel: Parcel, payments: Payment[]): { status: PaymentStatus; paidCents: number; balanceCents: number } {
  const mine = payments.filter((p) => p.parcelId === parcel.id);
  const paidCents = mine.filter((p) => p.currency === parcel.fee.currency).reduce((n, p) => n + p.cents, 0);
  if (mine.some((p) => p.settlesFee) || paidCents >= parcel.fee.cents) return { status: "paid", paidCents, balanceCents: 0 };
  return { status: mine.length ? "part_paid" : "unpaid", paidCents, balanceCents: parcel.fee.cents - paidCents };
}
