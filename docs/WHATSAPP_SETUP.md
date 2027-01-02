# Switching on WhatsApp for Njira

Njira sends every parcel update and every sign-in code through WhatsApp, directly through Meta
(no middleman). This guide covers what you set up on Meta's side. The app side is already built.

Checked against Meta's WhatsApp Business Platform documentation on 1 January 2027. Meta moves
its menus around often, so if a button has a different name, look for the nearest match.

## What you need before you start

- A personal Facebook account (or a Meta managed account).
- A phone number for Njira to send from. It **must not be on WhatsApp or WhatsApp Business**
  already, because Meta won't accept numbers in use there unless you delete that account first.
  A new SIM is easiest. The number must be able to receive an SMS or a call once, for the code.
- A bank card for Meta's charges (you pay per message delivered, see "Costs" below).

You can do steps 1 to 6 now. Steps 7 and 8 need the app to be online at a web address, which
comes with the deploy.

## 1. Register as a Meta developer

Go to developers.facebook.com, log in with Facebook, and complete the developer registration.

## 2. Create the app

1. In the App Dashboard, click **Create App**.
2. Choose the use case **Connect with customers through WhatsApp**.
3. Pick your business portfolio, or create one (use your trading name).
4. Click **Start using the API**. On **API Setup**, create a WhatsApp Business account when asked.

Meta gives you a free **test number** straight away. On API Setup you can add your own phone
as a "To" number and send yourself a test message to see it work.

## 3. Add Njira's real number

1. On **API Setup**, choose **Add phone number**.
2. Enter the **display name** customers will see, for example your business name. Meta reviews it.
3. Enter the number and verify it with the code Meta sends by SMS or voice call.
4. Set a **two-step verification PIN** (6 digits). Write it down somewhere safe; you need it
   if the number is ever moved.

The number is ready when WhatsApp Manager shows its status as **Connected**.

## 4. Add a payment method

Add your card in Meta's billing settings for the WhatsApp account (WhatsApp Manager or
Business settings). Without it, paid messages stop once the free allowance runs out.

## 5. Make a permanent access key

The key Meta shows on API Setup expires after a day, so make a permanent one:

1. Open **Business settings** → **Users** → **System users** → **Add**. Give it a name like
   "Njira server" and the **Admin** role.
2. Select it → **Assign assets**:
   - your app, with **Manage app** (full control)
   - your WhatsApp account, with **Manage WhatsApp Business accounts** (full control)
3. Click **Generate token**, pick your app, choose **never expire**, and tick
   `business_management`, `whatsapp_business_management` and `whatsapp_business_messaging`.
4. Copy the token and keep it private. It works like a password for sending as Njira.

## 6. Collect four values

| Value | Where to find it | Safe to share in chat? |
|---|---|---|
| Phone number ID | API Setup, under the "From" number (a long number, not the phone number itself) | Yes |
| WhatsApp Business account ID | API Setup, or WhatsApp Manager → Account tools | Yes |
| Access token | From step 5 | **No** |
| App secret | App Dashboard → App settings → Basic → App secret | **No** |

Send the two IDs whenever you like. **Don't paste the token or the app secret into chat.**
They go straight into the hosting provider's secret settings when we deploy, and I'll show you where.

## 7. Get the message templates approved (after deploy)

Meta only lets a business start a WhatsApp conversation with a pre-approved **template**.
Njira uses five:

| Template | Goes to | Says |
|---|---|---|
| `njira_parcel_on_way` | Recipient | Who is sending them a parcel, the carrier and the tracking code, with a **Track parcel** button |
| `njira_sender_pin` | Sender | The delivery PIN to pass on to the recipient |
| `njira_parcel_update` | Recipient | Loaded, at Beitbridge, cleared customs, out for delivery |
| `njira_parcel_delivered` | Sender | Who collected it and where |
| `njira_login_code` | Carrier | The six-digit sign-in code, with a **Copy code** button |

One command creates all five (it needs the app's web address for the Track button):

```bash
npm run wa:templates   # submit them for review
npm run wa:status      # check: PENDING, APPROVED or REJECTED
```

Meta says a decision can take **up to 24 hours**. If one is rejected, the reason shows in
`wa:status`; we edit the wording and submit again.

## 8. Connect delivery receipts (after deploy)

So the Messages page can show **Delivered**, **Read** or **Not delivered**:

1. App Dashboard → **WhatsApp** → **Configuration** (or **Use cases** → **Customize** →
   **Configuration**).
2. **Callback URL**: `https://<your Njira address>/api/whatsapp/webhook`
3. **Verify token**: the same random text as `WHATSAPP_VERIFY_TOKEN` in the app settings.
4. Click **Verify and save**, then subscribe to the **messages** field.

Then set `MESSAGE_PROVIDER=whatsapp` in the app settings and restart. Messages start going out.

## Limits for a new business

- A new business can message **250 different people in any 24 hours**. That's plenty for a pilot.
- To go up to 2,000, either complete **business verification** in Business settings, or send
  2,000 good-quality messages to different people within 30 days. Higher tiers then come
  automatically as long as people don't block or report the messages.
- A new business can register 2 phone numbers at first.

## Costs

- Meta charges **per message delivered**. Price depends on the type (Njira's parcel messages are
  "utility", sign-in codes are "authentication") and the recipient's country.
- Since 1 October 2026, utility messages are charged even when the customer wrote to you first.
- Meta only changes prices on 1 January, 1 April, 1 July and 1 October. Its rate card is linked
  from the pricing page in its developer docs.
- Earlier estimate in the project chat: about US$0.004 per message to Zimbabwe and US$0.0095 to
  South Africa (from a third-party list; check Meta's rate card before relying on it).

---

## For developers

Settings (see `.env.example`):

```
MESSAGE_PROVIDER=whatsapp
WHATSAPP_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_WABA_ID=...
WHATSAPP_APP_SECRET=...
WHATSAPP_VERIFY_TOKEN=...
WHATSAPP_API_VERSION=v26.0
WHATSAPP_TEMPLATE_LANG=en
NEXT_PUBLIC_BASE_URL=https://...
```

- `lib/templates.ts` holds the template wording (`WHATSAPP_TEMPLATES`) and builds each message;
  the template text and the local preview come from the same definitions.
- `lib/whatsapp.ts` builds Cloud API payloads (named body parameters, URL button suffix, copy-code
  auth template), sends them, explains common Meta error codes, verifies `X-Hub-Signature-256`,
  and parses status webhooks.
- `lib/messaging.ts` sends the outbox. Network errors, 5xx, and rate limits (130429, 131056)
  stay queued for up to 5 attempts; other errors mark the message failed with a plain reason.
- `app/api/whatsapp/webhook/route.ts` answers Meta's verification GET and applies receipts.
  Receipts only move a message forward (sent → delivered → read), so late or repeated
  webhooks are harmless.
- Sign-in: if the WhatsApp code can't be sent, test mode (`OTP_DEV_MODE=true`) shows the code on
  screen; otherwise the person gets an error.
- The Meta copy-code docs mention a handshake needed only for the one-tap autofill variant,
  which Njira doesn't use.
- `WHATSAPP_API_BASE` points at a fake Graph API for local testing.
