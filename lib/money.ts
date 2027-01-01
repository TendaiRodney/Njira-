// Amounts are stored as integer cents with a currency, never as floats.
export const CURRENCIES = ["USD", "ZAR", "ZWG"] as const;
export type Currency = (typeof CURRENCIES)[number];

export function isCurrency(v: unknown): v is Currency {
  return typeof v === "string" && (CURRENCIES as readonly string[]).includes(v);
}

/** Parses "120", "120.5", "1 200,50" into cents. Returns null if invalid or negative. */
export function parseAmount(input: string): number | null {
  const cleaned = input.trim().replace(/\s/g, "").replace(",", ".");
  if (cleaned === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ""] = cleaned.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

const SYMBOL: Record<Currency, string> = { USD: "US$", ZAR: "R", ZWG: "ZiG " };

export function formatMoney(cents: number, currency: Currency): string {
  const value = (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${SYMBOL[currency]}${value}`;
}
