import Link from "next/link";
import { requireCarrier } from "@/lib/session.ts";
import { listParcels, listPayments } from "@/lib/store.ts";
import { paymentStatus } from "@/lib/payments.ts";
import { formatMoney, type Currency } from "@/lib/money.ts";
import { methodLabel, PAYMENT_METHODS } from "@/lib/types.ts";
import { TopBar } from "@/components/TopBar.tsx";

export const metadata = { title: "Money · Njira" };

const TZ = "Africa/Harare";
const day = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });

function sumBy(list: { cents: number; currency: Currency }[]) {
  const m = new Map<Currency, number>();
  for (const x of list) m.set(x.currency, (m.get(x.currency) ?? 0) + x.cents);
  return [...m].map(([c, cents]) => formatMoney(cents, c)).join(" · ") || "—";
}

export default async function PaymentsPage() {
  const { user } = await requireCarrier();
  const [payments, parcels] = await Promise.all([listPayments(user.id), listParcels(user.id)]);
  const today = day(new Date().toISOString());
  const weekAgo = Date.now() - 7 * 86_400_000;
  const todays = payments.filter((p) => day(p.receivedAt) === today);
  const week = payments.filter((p) => new Date(p.receivedAt).getTime() >= weekAgo);
  const byCode = new Map(parcels.map((p) => [p.id, p]));
  const unpaid = parcels
    .map((p) => ({ p, s: paymentStatus(p, payments) }))
    .filter((x) => x.s.status !== "paid");

  return (
    <>
      <TopBar />
      <main>
        <div>
          <span className="eyebrow">Fees received</span>
          <h1>Money</h1>
        </div>
        <div className="grid2">
          <div className="stat"><span className="muted small">Today</span><b style={{ fontSize: "1.3rem" }}>{sumBy(todays)}</b></div>
          <div className="stat"><span className="muted small">Last 7 days</span><b style={{ fontSize: "1.3rem" }}>{sumBy(week)}</b></div>
        </div>

        <section className="card">
          <h2>Last 7 days by method</h2>
          <div className="scroll">
            <table className="grid">
              <thead><tr><th>Method</th><th className="num">Payments</th><th className="num">Total</th></tr></thead>
              <tbody>
                {PAYMENT_METHODS.map((m) => {
                  const list = week.filter((p) => p.method === m.id);
                  if (list.length === 0) return null;
                  return <tr key={m.id}><td>{m.label}</td><td className="num">{list.length}</td><td className="num">{sumBy(list)}</td></tr>;
                })}
                {week.length === 0 && <tr><td colSpan={3} className="muted">No payments in the last 7 days.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card">
          <h2>Still owed ({unpaid.length})</h2>
          {unpaid.length === 0 ? (
            <p className="muted">Every parcel is paid.</p>
          ) : (
            <ul className="list">
              {unpaid.map(({ p, s }) => (
                <li key={p.id}>
                  <Link href={`/parcels/${p.id}`}>
                    <span><b className="mono">{p.trackingCode}</b><br /><span className="small muted">{p.recipient.name}, {p.recipient.city}{p.payment === "collect" ? " · pays on delivery" : ""}</span></span>
                    <b>{formatMoney(s.balanceCents, p.fee.currency)}</b>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2>Recent payments</h2>
          {payments.length === 0 ? (
            <p className="muted">No payments recorded yet.</p>
          ) : (
            <ul className="list small">
              {payments.slice(0, 50).map((pay) => {
                const parcel = byCode.get(pay.parcelId);
                return (
                  <li key={pay.id}>
                    <Link href={`/parcels/${pay.parcelId}`}>
                      <span>
                        <span className="mono">{parcel?.trackingCode}</span> · {methodLabel(pay.method)}{pay.reference ? ` · ${pay.reference}` : ""}
                        <br /><span className="muted">{new Date(pay.receivedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: TZ })}</span>
                      </span>
                      <b>{formatMoney(pay.cents, pay.currency)}</b>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
