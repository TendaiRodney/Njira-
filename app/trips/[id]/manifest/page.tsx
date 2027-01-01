import { notFound } from "next/navigation";
import { requireCarrier } from "@/lib/session.ts";
import { getTrip, listTripParcels } from "@/lib/store.ts";
import { formatMoney, type Currency } from "@/lib/money.ts";
import { formatPhone } from "@/lib/phone.ts";
import { laneLabel } from "@/lib/types.ts";
import { TopBar } from "@/components/TopBar.tsx";
import { PrintButton } from "@/components/PrintButton.tsx";

export const metadata = { title: "Manifest · Njira" };

export default async function ManifestPage({ params }: { params: Promise<{ id: string }> }) {
  const { user, carrier } = await requireCarrier();
  const { id } = await params;
  const trip = await getTrip(user.id, id);
  if (!trip) notFound();
  const parcels = await listTripParcels(user.id, id);

  const totals = new Map<Currency, number>();
  for (const p of parcels) totals.set(p.declaredValue.currency, (totals.get(p.declaredValue.currency) ?? 0) + p.declaredValue.cents);
  const pieces = parcels.reduce((n, p) => n + p.pieces, 0);
  const weight = parcels.reduce((n, p) => n + (p.weightKg ?? 0), 0);
  const doc = (kind: string) => carrier.documents.find((d) => d.kind === kind)?.number ?? "—";

  return (
    <>
      <TopBar />
      <main style={{ maxWidth: 1000 }}>
        <div className="row no-print">
          <PrintButton label="Print manifest" />
          <span className="muted small">Prints on A4. Hand a copy to your clearing agent at Beitbridge.</span>
        </div>
        <div className="manifest">
          <h1>Consolidated cargo manifest</h1>
          <div className="head">
            <div><b>Carrier:</b> {carrier.businessName}</div>
            <div><b>Contact:</b> {carrier.contactName}, {formatPhone(user.phone)}</div>
            <div><b>Operator licence:</b> {doc("operator_licence")}</div>
            <div><b>Cross-border permit:</b> {doc("cross_border_permit")}</div>
            <div><b>Trip:</b> {trip.reference}</div>
            <div><b>Route:</b> {laneLabel(trip.lane)} via Beitbridge</div>
            <div><b>Vehicle:</b> {trip.vehicleRegistration}</div>
            <div><b>Driver:</b> {trip.driverName}</div>
            <div><b>Departure:</b> {trip.departureDate}</div>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>#</th><th>Tracking</th><th>Sender</th><th>Consignee</th><th>Destination</th><th>Description of goods</th>
                  <th className="num">Pcs</th><th className="num">Kg</th><th className="num">Declared value</th>
                </tr>
              </thead>
              <tbody>
                {parcels.map((p, i) => (
                  <tr key={p.id}>
                    <td className="num">{i + 1}</td>
                    <td>{p.trackingCode}</td>
                    <td>{p.sender.name}<br />{formatPhone(p.sender.phone)}</td>
                    <td>{p.recipient.name}<br />{formatPhone(p.recipient.phone)}</td>
                    <td>{p.recipient.city}</td>
                    <td>{p.description}</td>
                    <td className="num">{p.pieces}</td>
                    <td className="num">{p.weightKg ?? "—"}</td>
                    <td className="num">{formatMoney(p.declaredValue.cents, p.declaredValue.currency)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan={6}>Totals · {parcels.length} consignments</th>
                  <th className="num">{pieces}</th>
                  <th className="num">{Math.round(weight * 10) / 10}</th>
                  <th className="num">{[...totals].map(([c, cents]) => formatMoney(cents, c)).join(" + ") || "—"}</th>
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="sign">
            <div>Driver signature</div>
            <div>Clearing agent</div>
            <div>Date and stamp</div>
          </div>
        </div>
      </main>
    </>
  );
}
