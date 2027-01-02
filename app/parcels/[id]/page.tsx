import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { requireCarrier } from "@/lib/session.ts";
import { getParcel } from "@/lib/store.ts";
import { baseUrl } from "@/lib/baseUrl.ts";
import { formatMoney } from "@/lib/money.ts";
import { formatPhone } from "@/lib/phone.ts";
import { PARCEL_STATUSES, statusLabel } from "@/lib/types.ts";
import { getTrip, listMessages, listPayments } from "@/lib/store.ts";
import { PaymentForm } from "@/components/PaymentForm.tsx";
import { paymentStatus } from "@/lib/payments.ts";
import { methodLabel } from "@/lib/types.ts";
import { messagePill } from "@/lib/messageStatus.ts";
import { DeliverForm } from "@/components/DeliverForm.tsx";
import { TopBar } from "@/components/TopBar.tsx";
import { PrintButton } from "@/components/PrintButton.tsx";

export const metadata = { title: "Parcel · Njira" };

export default async function ParcelPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ new?: string; delivered?: string }>;
}) {
  const { user, carrier } = await requireCarrier();
  const { id } = await params;
  const { new: isNew, delivered: justDelivered } = await searchParams;
  const parcel = await getParcel(user.id, id);
  if (!parcel) notFound();

  const trackUrl = `${await baseUrl()}/t/${parcel.trackingCode}`;
  const qr = await QRCode.toDataURL(trackUrl, { margin: 1, width: 320, errorCorrectionLevel: "M" });
  const created = new Date(parcel.createdAt);
  const trip = parcel.tripId ? await getTrip(user.id, parcel.tripId) : null;
  const feeText = formatMoney(parcel.fee.cents, parcel.fee.currency);
  const payments = await listPayments(user.id, parcel.id);
  const pay = paymentStatus(parcel, payments);
  const messages = (await listMessages(user.id, 500)).filter((m) => m.parcelId === parcel.id);
  const shareText =
    `Your parcel to ${parcel.recipient.name} in ${parcel.recipient.city} is with ${carrier.businessName}. ` +
    `Track it: ${trackUrl}` +
    (parcel.deliveryPin ? `\nThe recipient must give the driver this PIN at delivery: ${parcel.deliveryPin}` : "");
  const waLink = `https://wa.me/${parcel.sender.phone.replace("+", "")}?text=${encodeURIComponent(shareText)}`;
  const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Harare" });

  return (
    <>
      <TopBar />
      <main>
        {isNew && <p className="success no-print">Parcel saved. Print the label and stick it on the parcel, then send the sender the PIN.</p>}
        {justDelivered && <p className="success no-print">Delivery recorded.</p>}

        <div className="row between no-print">
          <h1 className="mono">{parcel.trackingCode}</h1>
          <span className="pill status">{statusLabel(parcel.status)}</span>
        </div>

        <div className="label" aria-label="Parcel label">
          <div className="meta"><b>{carrier.businessName}</b><span>{created.toLocaleDateString("en-GB")}</span></div>
          <hr />
          <div>
            <div className="small">DELIVER TO</div>
            <div className="to">{parcel.recipient.name}</div>
            <div className="mono">{formatPhone(parcel.recipient.phone)}</div>
            <div className="city">{parcel.recipient.city}</div>
            {parcel.recipient.address && <div className="small">{parcel.recipient.address}</div>}
          </div>
          <hr />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt={`QR code for ${trackUrl}`} />
          <div className="code">{parcel.trackingCode}</div>
          <hr />
          <div className="meta">
            <span>From: {parcel.sender.name}</span>
            <span>{parcel.pieces} pc{parcel.pieces === 1 ? "" : "s"}{parcel.weightKg ? ` · ${parcel.weightKg} kg` : ""}</span>
          </div>
          {parcel.payment === "collect" && (
            <div className="meta"><b>COLLECT {formatMoney(parcel.fee.cents, parcel.fee.currency)} ON DELIVERY</b></div>
          )}
        </div>

        <div className="row no-print">
          <PrintButton />
          <Link className="btn secondary" href="/parcels/new">Next parcel</Link>
        </div>

        {parcel.deliveryPin && parcel.status !== "delivered" && (
          <section className="card no-print">
            <h2>Delivery PIN</h2>
            <p className="pin">{parcel.deliveryPin}</p>
            <p className="muted small">
              Give this to the sender, not on the label. The sender passes it to {parcel.recipient.name}, who tells the driver at hand-over.
            </p>
            <a className="btn secondary" href={waLink} target="_blank" rel="noopener noreferrer">Send PIN and tracking link to sender on WhatsApp</a>
          </section>
        )}

        <section className="card no-print">
          <h2>Progress</h2>
          {trip && <p className="small">On trip <a className="mono" href={`/trips/${trip.id}`}>{trip.reference}</a></p>}
          <ol className="timeline">
            {PARCEL_STATUSES.map((s, i) => {
              const ev = parcel.events.find((e) => e.status === s.id);
              const cur = PARCEL_STATUSES.findIndex((x) => x.id === parcel.status);
              return (
                <li key={s.id} className={i < cur ? "done" : i === cur ? "current" : ""}>
                  <span>
                    <b style={{ fontWeight: ev ? 600 : 400 }} className={ev ? "" : "muted"}>{s.label}</b>
                    {ev && <><br /><span className="small muted">{when(ev.at)}{ev.note ? ` · ${ev.note}` : ""}</span></>}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>

        {parcel.pod ? (
          <section className="card no-print">
            <h2>Proof of delivery</h2>
            <dl className="kv">
              <dt>Collected by</dt><dd>{parcel.pod.receivedBy}</dd>
              <dt>When</dt><dd>{when(parcel.pod.at)}</dd>
              <dt>PIN</dt><dd>{parcel.pod.pinVerified ? <span className="pill ok">Checked</span> : <span className="pill expiring">Not given</span>}</dd>
              {parcel.pod.cashCollected !== null && (
                <><dt>Cash</dt><dd>{parcel.pod.cashCollected ? `${feeText} collected` : <span className="pill expired">Not collected</span>}</dd></>
              )}
            </dl>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {parcel.pod.photo && <img className="pod-photo" src={`/photos/${parcel.pod.photo}`} alt={`Delivery photo for ${parcel.trackingCode}`} />}
          </section>
        ) : (
          <section className="card no-print">
            <h2>Deliver</h2>
            <DeliverForm parcelId={parcel.id} collect={parcel.payment === "collect"} feeText={feeText} hasPin={Boolean(parcel.deliveryPin)} />
          </section>
        )}

        <section className="card no-print">
          <div className="row between">
            <h2>Payment</h2>
            <span className={`pill ${pay.status === "paid" ? "ok" : pay.status === "part_paid" ? "expiring" : "expired"}`}>
              {pay.status === "paid" ? "Paid" : pay.status === "part_paid" ? `Owes ${formatMoney(pay.balanceCents, parcel.fee.currency)}` : "Not paid"}
            </span>
          </div>
          <p className="small muted">Fee {feeText}{parcel.payment === "collect" ? ", to collect on delivery" : ""}.</p>
          {payments.length > 0 && (
            <ul className="list small">
              {payments.map((p) => (
                <li key={p.id} style={{ padding: "8px 0", display: "flex", justifyContent: "space-between", gap: 12 }}>
                  <span>{methodLabel(p.method)}{p.reference ? ` · ${p.reference}` : ""}<br /><span className="muted">{when(p.receivedAt)}</span></span>
                  <b>{formatMoney(p.cents, p.currency)}</b>
                </li>
              ))}
            </ul>
          )}
          {pay.status !== "paid" && (
            <details>
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>Record a payment</summary>
              <div style={{ marginTop: 12 }}>
                <PaymentForm parcelId={parcel.id} balance={(pay.balanceCents / 100).toFixed(2)} currency={parcel.fee.currency} />
              </div>
            </details>
          )}
        </section>

        <section className="card no-print">
          <h2>Messages</h2>
          {messages.length === 0 ? (
            <p className="muted small">No messages yet.</p>
          ) : (
            <ul className="list small">
              {messages.map((m) => (
                <li key={m.id} style={{ padding: "8px 0" }}>
                  <span className="muted">To {formatPhone(m.to)} · {when(m.createdAt)} · </span>
                  <span className={`pill ${messagePill(m).cls}`}>{messagePill(m).label}</span>
                  <br />
                  {m.body}
                  {m.error && <><br /><span className="small" style={{ color: "var(--warn)" }}>{m.error}</span></>}
                </li>
              ))}
            </ul>
          )}
          {messages.some((m) => m.provider === "test") && (
            <p className="muted small">WhatsApp isn't switched on yet, so these messages show what would be sent. Use the WhatsApp button above to send the PIN yourself for now.</p>
          )}
        </section>

        <section className="card no-print">
          <h2>Details</h2>
          <dl className="kv">
            <dt>Sender</dt><dd>{parcel.sender.name}, <span className="mono">{formatPhone(parcel.sender.phone)}</span></dd>
            <dt>Recipient</dt><dd>{parcel.recipient.name}, <span className="mono">{formatPhone(parcel.recipient.phone)}</span></dd>
            <dt>Contents</dt><dd>{parcel.description}</dd>
            <dt>Declared value</dt><dd>{formatMoney(parcel.declaredValue.cents, parcel.declaredValue.currency)}</dd>
            <dt>Fee</dt><dd>{formatMoney(parcel.fee.cents, parcel.fee.currency)} ({parcel.payment === "collect" ? "collect on delivery" : "paid"})</dd>
            <dt>Tracking link</dt><dd><a href={trackUrl}>{trackUrl}</a></dd>
          </dl>
        </section>
      </main>
    </>
  );
}
