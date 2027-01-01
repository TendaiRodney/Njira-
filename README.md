# Njira

Parcel intake, labels and tracking for cross-border carriers (omalayitsha) on the
Johannesburg ⇄ Zimbabwe run. The MVP described in the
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

- **Messages to senders and recipients**: every parcel event (taken in, loaded, at the
  border, cleared, out for delivery, delivered) queues a short WhatsApp/SMS text in an outbox,
  written in the same save as the event. `lib/messaging.ts` sends the outbox through a
  `MessageSender`: the test sender (default) only shows them on the Messages page, and the
  WhatsApp sender sends approved templates through Meta's Cloud API, with delivery receipts
  and sign-in codes over WhatsApp. Setup: [docs/WHATSAPP_SETUP.md](docs/WHATSAPP_SETUP.md).
- **Beitbridge queue**: drivers report their expected wait and queue length each way. The
  Border page shows the median of the last six hours and warns at month-end.
- **Money**: record payments by cash, EcoCash, InnBucks, bank or remittance, in any currency.
  Parcels show paid, part paid or not paid; intake "paid now" and cash collected at delivery
  are recorded automatically. The Money page totals today and the last 7 days by method
  and lists what is still owed.
- **Offline**: installable, with a service worker that keeps recently opened pages and the
  app files on the phone. The Scan page saves scans made without signal and sends them in
  order when the phone reconnects.

## Run it

```bash
npm install
cp .env.example .env.local   # edit SESSION_SECRET
npm run dev                  # http://localhost:3000
npm test                     # unit tests (Node's built-in runner)
npm run typecheck
TEST_PG_ADMIN_URL=postgres://postgres@localhost:5432/postgres npm run test:pg   # same tests on Postgres
```

Requires Node 22.18 or newer.

## How it's built

- Next.js 16 (App Router, server actions), TypeScript, plain CSS. Installable as a web app.
- **Storage**: `lib/store.ts` picks a backend. With `DATABASE_URL` set it uses Postgres
  (Supabase) through `lib/store-pg.ts`; without it, `lib/store-json.ts` keeps everything in
  `data/db.json` for local work. The schema is in `supabase/migrations/` and is applied by
  `npm run db:migrate`. Row-level security is on with no policies, so Supabase's public
  Data API sees nothing; only the server reaches the data.
- **Photos**: with `SUPABASE_URL` and `SUPABASE_SECRET_KEY` set, proof-of-delivery photos go
  to a private Supabase Storage bucket; otherwise to `data/uploads`.
- Sessions are an HMAC-signed, http-only cookie (`lib/token.ts`, `lib/session.ts`).

## Next

1. Go online: [docs/DEPLOY.md](docs/DEPLOY.md) (Supabase + Render, about US$7 a month to start).
2. Follow [docs/WHATSAPP_SETUP.md](docs/WHATSAPP_SETUP.md) to switch on WhatsApp.
