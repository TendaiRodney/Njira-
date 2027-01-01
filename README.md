# Njira

Parcel intake, labels and tracking for cross-border carriers (omalayitsha) on the
Johannesburg ⇄ Zimbabwe run. First slice of the MVP described in the
[concept page](https://claude.ai/artifact/L81VMTsyfSqrNsbdHLNoGj).

## What works today

- **Phone sign-in** with a six-digit one-time code (ZW +263 and ZA +27 mobiles).
  No SMS provider yet: in test mode the code is shown on screen.
- **Carrier profile**: business, routes, up to three vehicles, and compliance papers
  (operator licence, route authority, cross-border permit, roadworthy, COMESA Yellow
  Card, driver's licence) with expiry warnings on the dashboard.
- **Parcel intake**: sender, recipient, contents, declared value, fee in USD, ZAR or ZiG,
  paid now or collect on delivery.
- **Printable label** (100 × 150 mm) with a QR code and a tracking code like `NJ-7KQ4XM`.
- **Public tracking page** at `/t/<code>` that shows progress only, never phones, contents or values.
- **Trips and load manifest**: start a trip (route, vehicle, driver, date), load parcels by
  ticking them or scanning labels, and print an A4 consolidated cargo manifest with
  declared values and totals for the clearing agent at Beitbridge.
- **Scanning**: `/scan` reads label QR codes with the phone camera (Chrome on Android, via
  the built-in BarcodeDetector) or takes a typed code, and moves each parcel to loaded,
  at the border, cleared or out for delivery. Whole-trip buttons update every parcel at once.
- **Proof of delivery**: each parcel gets a four-digit delivery PIN (not printed on the label)
  that the sender passes to the recipient, with a WhatsApp share button. At hand-over the
  driver enters the PIN, or takes a photo if the recipient has no PIN, and ticks cash collected
  for collect-on-delivery parcels. Photos are shrunk on the phone before upload and only the
  signed-in carrier can view them.

## Run it

```bash
npm install
cp .env.example .env.local   # edit SESSION_SECRET
npm run dev                  # http://localhost:3000
npm test                     # unit tests (Node's built-in runner)
npm run typecheck
```

Requires Node 22.18 or newer.

## How it's built

- Next.js 16 (App Router, server actions), TypeScript, plain CSS. Installable as a web app.
- **Mock backend**: `lib/store.ts` keeps everything in `data/db.json`. Every function is
  async, so it can be replaced with a Supabase version without changing pages.
  `supabase/schema.sql` is the target schema with row-level security.
- Sessions are an HMAC-signed, http-only cookie (`lib/token.ts`, `lib/session.ts`).

## Next

1. WhatsApp/SMS updates to recipients (needs a provider, e.g. Africa's Talking or Twilio).
2. Beitbridge queue reports from drivers, payment logging.
3. Move to Supabase and deploy.
