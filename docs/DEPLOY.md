# Putting Njira online

This guide takes Njira from "works on a laptop" to a real web address that carriers can
open on their phones, **for free** during the test phase. The app keeps working without
WhatsApp: sign-in codes show on screen until WhatsApp is switched on.

## What it costs

| Piece | Service | Test phase (now) | When customers rely on it |
|---|---|---|---|
| The app itself | Render, Frankfurt | **Free** web service, US$0 | Starter, about US$7/month |
| Database + photo storage | Supabase, Frankfurt | **Free** plan, US$0 | Pro, from US$25/month |
| Code | GitHub | Free (you already have it) | Free |
| WhatsApp messages | Meta | pay per message, see [WHATSAPP_SETUP.md](WHATSAPP_SETUP.md) | same |

**Test phase: US$0 a month.** Later: about US$7 (app always on), then about US$32 (with
Supabase backups).

### What "free" means in practice

- **The app falls asleep.** Render's free service sleeps after 15 minutes with no visits.
  The next person to open it waits **about a minute** on a loading page, then it's quick
  again. Fine for testing with a few carriers; annoying at a busy loading point. This is the
  main reason to move to the US$7 plan.
- **Render says free services are not for production.** It may restart them at any time and
  can suspend one that makes unusually heavy traffic. There's one instance only, no shell.
- **750 free hours a month** per Render account: enough for this one app running all month.
  Don't add a second free service or it can run out and be suspended until the 1st.
- **Supabase Free pauses after a week with nobody using it** and keeps no backups. Daily use
  keeps it awake. If it pauses, press **Restore** in Supabase. Move to Pro before you hold
  records customers depend on.
- Nothing is lost when the app sleeps or restarts: data and photos live in Supabase, not on
  Render.
- Neither service has an African region. Frankfurt is the closest both offer, so the app and
  database sit together.

### Bank card

Render's docs don't say whether the free plan needs a card, but people reported in late 2026
that Render asks for one (with a US$1 check that is refunded) before the first free
deploy. You may need a card even though you won't be charged. Supabase Free doesn't ask for one.

Vercel's free Hobby plan is for "personal or non-commercial use" only, so Njira can't use it.

Prices and limits were checked in January 2027 and can change.

## Accounts you need to create

1. **Supabase**: https://supabase.com, sign up with your GitHub account. Free.
2. **Render**: https://render.com, sign up with your GitHub account. Free, but it may ask
   for a card (see above).
3. **Meta (for WhatsApp)**: already covered in [WHATSAPP_SETUP.md](WHATSAPP_SETUP.md). Not
   needed to go online; the app runs without it.

You already have **GitHub** with the code in `TendaiRodney/Njira-`.

## Step by step

### 1. Create the Supabase project (free)

1. In Supabase, click **New project**.
2. Name it `njira`. Choose a strong **database password** and save it in your password
   manager. **Region: Central EU (Frankfurt)**. Plan: Free.
3. Wait a minute while it starts.
4. Click **Connect** (top of the project page). Under **Session pooler**, copy the connection
   string. It looks like
   `postgresql://postgres.<ref>:[YOUR-PASSWORD]@aws-0-eu-central-1.pooler.supabase.com:5432/postgres`.
   Replace `[YOUR-PASSWORD]` with the password from step 2. This is your `DATABASE_URL`.
5. Go to **Project Settings → API keys**. Copy the **secret key** (starts with `sb_secret_`).
   This is your `SUPABASE_SECRET_KEY`. Treat it like a password.
6. Go to **Project Settings → Data API** (or **API**) and copy the **Project URL**
   (`https://<ref>.supabase.co`). This is your `SUPABASE_URL`.

You don't need to create any tables or storage buckets. The app creates the tables when it
deploys and creates the private `delivery-photos` bucket on the first photo.

### 2. Keep the keys private

The database password, `DATABASE_URL` and the secret key give full access to all data.
**Don't paste them into chat, email or WhatsApp.** They go straight into Render's
environment settings in the next step, and nowhere else.

### 3. Create the app on Render (free)

1. In Render, click **New → Blueprint** and connect the `TendaiRodney/Njira-` repository.
   Render reads `render.yaml` from the repo and sets almost everything up.
2. The blueprint already picks the **Free** instance. Leave it.
3. It will ask for the values marked "sync: false". Fill in:
   - `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY` from step 1.
   - `NEXT_PUBLIC_BASE_URL`: leave a placeholder for now, e.g. `https://njira.onrender.com`.
   - The `WHATSAPP_...` values: leave empty for now.
4. Click **Apply**. Render builds the app, creates the database tables
   (`npm run db:migrate`, run each time the app starts), and starts it. The first build takes a few minutes.
5. Copy the app's address from the top of the Render page (something like
   `https://njira-xxxx.onrender.com`). Set `NEXT_PUBLIC_BASE_URL` to exactly that in
   **Environment**, and save. Render redeploys. This address is what QR codes on labels point to.
6. Open the address on your phone. Sign in with your number: the code shows on screen
   because `OTP_DEV_MODE` is on until WhatsApp is set up.

### 4. Later: stop it falling asleep (about US$7/month)

When carriers use it every day, go to the service in Render → **Settings → Instance Type**
and pick **Starter**. Nothing else changes.

### 5. Later: a proper domain

Buy a domain (for example `njira.co.zw` or `njira.app`), add it under **Settings → Custom
Domains** in Render, and change `NEXT_PUBLIC_BASE_URL` to it. Do this before printing many
labels, because old labels keep pointing at the old address.

### 6. Later: switch on WhatsApp

Once Meta has approved the templates ([WHATSAPP_SETUP.md](WHATSAPP_SETUP.md)):

1. In Render → **Environment**, fill in `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`,
   `WHATSAPP_WABA_ID`, `WHATSAPP_APP_SECRET`.
2. Set `MESSAGE_PROVIDER` to `whatsapp` and `OTP_DEV_MODE` to `false`.
3. In Meta's webhook settings use `https://<your address>/api/whatsapp/webhook` and the
   `WHATSAPP_VERIFY_TOKEN` value Render generated (shown in **Environment**).

**Important:** until step 6 is done, anyone who opens the address can sign in with any
number, because codes show on screen. That's fine for a closed test with a few carriers,
but switch on WhatsApp before sharing the link widely.

## For developers

- `lib/store.ts` uses Postgres when `DATABASE_URL` is set. In production it refuses to
  start without it, unless `NJIRA_ALLOW_FILE_STORE=true`.
- Migrations live in `supabase/migrations/*.sql`. `npm run db:migrate` applies each file
  once, inside a transaction, and records it in `schema_migrations`. Render runs it before
  each start (in `startCommand`, because Render's pre-deploy command isn't available on the
  free instance). A Postgres advisory lock stops two instances migrating at once. Add a new numbered file for each schema change; never
  edit an applied one.
- Use the **Session pooler** (port 5432) or a direct connection. The client is created with
  `prepare: false`, so the Transaction pooler (port 6543) also works if you ever need it.
- Row-level security is enabled on every table with no policies, so Supabase's Data API
  (anon and publishable keys) can't read anything. Only the server, connecting as the
  database owner, sees data.
- Photos are stored in the private bucket `delivery-photos` and served through
  `/photos/<name>` only to the carrier who owns the parcel.
- `/api/health` checks the database connection; Render uses it to decide a deploy is healthy.
- Tests: `npm test` (JSON file) and `TEST_PG_ADMIN_URL=... npm run test:pg` (throwaway Postgres
  database). Both run the same suite.
