// Phone numbers for the South Africa–Zimbabwe corridor, stored in E.164 form.
// Accepts local formats people actually type: 0771234567, 077 123 4567,
// +263 77 123 4567, 00263771234567, 0821234567, +27 82 123 4567.

export type Country = "ZW" | "ZA";

const RULES: Record<Country, { cc: string; nsnLength: number; mobilePrefix: RegExp }> = {
  // Zimbabwe mobiles: 71 (NetOne), 73 (Telecel), 77/78 (Econet), 9 digits after the country code.
  ZW: { cc: "263", nsnLength: 9, mobilePrefix: /^7[1378]/ },
  // South Africa mobiles: 6x, 7x, 8x, 9 digits after the country code.
  ZA: { cc: "27", nsnLength: 9, mobilePrefix: /^[678]/ },
};

export type PhoneResult = { ok: true; e164: string; country: Country } | { ok: false; error: string };

export function normalizePhone(input: string, defaultCountry: Country = "ZW"): PhoneResult {
  let digits = input.replace(/[\s\-().]/g, "");
  if (!/^\+?\d+$/.test(digits)) return { ok: false, error: "Use digits only, for example 077 123 4567." };

  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = RULES[defaultCountry].cc + digits.slice(1);

  for (const country of Object.keys(RULES) as Country[]) {
    const rule = RULES[country];
    if (!digits.startsWith(rule.cc)) continue;
    const nsn = digits.slice(rule.cc.length);
    if (nsn.length !== rule.nsnLength || !rule.mobilePrefix.test(nsn)) {
      return { ok: false, error: `That doesn't look like a ${country === "ZW" ? "Zimbabwe" : "South Africa"} mobile number.` };
    }
    return { ok: true, e164: `+${digits}`, country };
  }
  return { ok: false, error: "Only Zimbabwe (+263) and South Africa (+27) mobile numbers are supported for now." };
}

export function formatPhone(e164: string): string {
  const m263 = e164.match(/^\+263(\d{2})(\d{3})(\d{4})$/);
  if (m263) return `+263 ${m263[1]} ${m263[2]} ${m263[3]}`;
  const m27 = e164.match(/^\+27(\d{2})(\d{3})(\d{4})$/);
  if (m27) return `+27 ${m27[1]} ${m27[2]} ${m27[3]}`;
  return e164;
}
