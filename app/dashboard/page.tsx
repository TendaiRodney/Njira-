import Link from "next/link";
import { requireCarrier } from "@/lib/session.ts";
import { listParcels, listPayments } from "@/lib/store.ts";
import { paymentStatus } from "@/lib/payments.ts";
import { complianceSummary } from "@/lib/compliance.ts";
import { formatMoney, type Currency } from "@/lib/money.ts";
import { statusLabel } from "@/lib/types.ts";
import { TopBar } from "@/components/TopBar.tsx";

export const metadata = { title: "Parcels · Njira" };

const STATE_TEXT = { missing: "Missing", expiring: "Expires soon", expired: "Expired", ok: "OK" } as const;

export default async function Dashboard() {
  const { carrier, user } = await requireCarrier();
  const parcels = await listParcels(user.id);
  const { problems } = complianceSummary(carrier);

  const open = parcels.filter((p) => p.status !== "delivered");
  const payments = await listPayments(user.id);
  const payState = new Map(parcels.map((p) => [p.id, paymentStatus(p, payments)]));
  const toCollect = parcels.filter((p) => payState.get(p.id)!.status !== "paid");
  const feesByCurrency = new Map<Currency, number>();
  for (const p of parcels) feesByCurrency.set(p.fee.currency, (feesByCurrency.get(p.fee.currency) ?? 0) + p.fee.cents);

  return (
    <>
      <TopBar />
      <main>
        <div className="row between">
          <div>
            <span className="eyebrow">{carrier.businessName}</span>
            <h1>Parcels</h1>
          </div>
          <div className="row">
            <Link className="btn secondary" href="/messages">Messages</Link>
            <Link className="btn" href="/parcels/new">+ New parcel</Link>
          </div>
        </div>

        <div className="stats">
          <div className="stat"><span className="muted small">Not yet delivered</span><b>{open.length}</b></div>
          <div className="stat"><span className="muted small">Not yet paid</span><b>{toCollect.length}</b></div>
          <div className="stat">
            <span className="muted small">Fees booked</span>
            <b style={{ fontSize: "1.2rem" }}>
              {feesByCurrency.size === 0 ? "—" : [...feesByCurrency].map(([c, cents]) => formatMoney(cents, c)).join(" · ")}
            </b>
          </div>
        </div>

        {problems.length > 0 && (
          <div className="notice">
            <b>Check your papers</b>
            <ul className="small" style={{ margin: "6px 0", paddingLeft: "1.2em" }}>
              {problems.map((p) => (
                <li key={p.id}>
                  {p.label} <span className={`pill ${p.state}`}>{STATE_TEXT[p.state]}</span>
                </li>
              ))}
            </ul>
            <Link href="/profile">Update profile</Link>
          </div>
        )}

        <section className="card">
          <h2>Recent parcels</h2>
          {parcels.length === 0 ? (
            <p className="muted">
              No parcels yet. Tap <b>New parcel</b> when a customer drops something off. You will get a label with a QR code to stick on it.
            </p>
          ) : (
            <ul className="list">
              {parcels.slice(0, 50).map((p) => (
                <li key={p.id}>
                  <Link href={`/parcels/${p.id}`}>
                    <span style={{ minWidth: 0 }}>
                      <b className="mono">{p.trackingCode}</b>
                      <br />
                      <span className="small muted">
                        {p.sender.name} → {p.recipient.name}, {p.recipient.city}
                      </span>
                    </span>
                    <span style={{ textAlign: "right" }}>
                      <span className="pill status">{statusLabel(p.status)}</span>
                      <br />
                      <span className="small muted">
                        {formatMoney(p.fee.cents, p.fee.currency)} {payState.get(p.id)!.status === "paid" ? "paid" : "unpaid"}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
