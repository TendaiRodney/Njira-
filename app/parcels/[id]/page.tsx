import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { requireCarrier } from "@/lib/session.ts";
import { getParcel } from "@/lib/store.ts";
import { baseUrl } from "@/lib/baseUrl.ts";
import { formatMoney } from "@/lib/money.ts";
import { formatPhone } from "@/lib/phone.ts";
import { statusLabel } from "@/lib/types.ts";
import { TopBar } from "@/components/TopBar.tsx";
import { PrintButton } from "@/components/PrintButton.tsx";

export const metadata = { title: "Parcel · Njira" };

export default async function ParcelPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ new?: string }>;
}) {
  const { user, carrier } = await requireCarrier();
  const { id } = await params;
  const { new: isNew } = await searchParams;
  const parcel = await getParcel(user.id, id);
  if (!parcel) notFound();

  const trackUrl = `${await baseUrl()}/t/${parcel.trackingCode}`;
  const qr = await QRCode.toDataURL(trackUrl, { margin: 1, width: 320, errorCorrectionLevel: "M" });
  const created = new Date(parcel.createdAt);

  return (
    <>
      <TopBar />
      <main>
        {isNew && <p className="success no-print">Parcel saved. Print the label and stick it on the parcel.</p>}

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
          <p className="muted small">Send the tracking link to the recipient on WhatsApp so they can follow the parcel. Automatic WhatsApp updates are coming next.</p>
        </section>
      </main>
    </>
  );
}
