import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCarrier } from "@/lib/session.ts";
import { getTrip, listTripParcels, listUnassignedParcels } from "@/lib/store.ts";
import { loadParcelsAction, setTripStatusAction, unloadParcelAction } from "@/app/actions/trips.ts";
import { laneLabel, statusLabel, TRIP_STATUSES } from "@/lib/types.ts";
import { TopBar } from "@/components/TopBar.tsx";

export const metadata = { title: "Trip · Njira" };

export default async function TripPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireCarrier();
  const { id } = await params;
  const trip = await getTrip(user.id, id);
  if (!trip) notFound();
  const [parcels, waiting] = await Promise.all([listTripParcels(user.id, id), listUnassignedParcels(user.id)]);
  const delivered = parcels.filter((p) => p.status === "delivered").length;
  const currentIdx = TRIP_STATUSES.findIndex((s) => s.id === trip.status);

  return (
    <>
      <TopBar />
      <main>
        <div className="row between">
          <div>
            <span className="eyebrow">{laneLabel(trip.lane)} · {trip.departureDate}</span>
            <h1 className="mono">{trip.reference}</h1>
            <p className="muted small">{trip.vehicleRegistration} · driver {trip.driverName}</p>
          </div>
          <div className="row">
            <Link className="btn secondary" href={`/trips/${trip.id}/manifest`}>Manifest</Link>
            <Link className="btn" href={`/scan?trip=${trip.id}&status=loaded`}>Scan to load</Link>
          </div>
        </div>

        <section className="card">
          <h2>Where is the truck?</h2>
          <p className="muted small">Tap the current stage. Every parcel on the trip is updated, and recipients see it on their tracking page.</p>
          <div className="steps">
            {TRIP_STATUSES.map((s, i) => (
              <form key={s.id} action={setTripStatusAction.bind(null, trip.id, s.id)}>
                <button type="submit" className={`btn small ${i === currentIdx ? "current" : "secondary"}`} disabled={i < currentIdx} aria-pressed={i === currentIdx}>
                  {s.label}
                </button>
              </form>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="row between">
            <h2>On this trip ({parcels.length})</h2>
            <span className="small muted">{delivered} delivered</span>
          </div>
          {parcels.length === 0 ? (
            <p className="muted">Nothing loaded yet. Tick parcels below or use <b>Scan to load</b>.</p>
          ) : (
            <div className="scroll">
              <table className="grid">
                <thead><tr><th>Code</th><th>Recipient</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {parcels.map((p) => (
                    <tr key={p.id}>
                      <td><Link className="mono" href={`/parcels/${p.id}`}>{p.trackingCode}</Link></td>
                      <td>{p.recipient.name}<br /><span className="small muted">{p.recipient.city}</span></td>
                      <td><span className="pill status">{statusLabel(p.status)}</span></td>
                      <td>
                        {trip.status === "loading" && p.status === "loaded" && (
                          <form action={unloadParcelAction.bind(null, trip.id, p.id)}>
                            <button type="submit" className="linkbtn small">Take off</button>
                          </form>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {trip.status === "loading" && (
          <section className="card">
            <h2>Waiting to be loaded ({waiting.length})</h2>
            {waiting.length === 0 ? (
              <p className="muted">All parcels you have taken in are on a trip.</p>
            ) : (
              <form action={loadParcelsAction.bind(null, trip.id)}>
                {waiting.map((p) => (
                  <label className="check" key={p.id}>
                    <input type="checkbox" name="parcel" value={p.id} defaultChecked style={{ width: "auto" }} />
                    <span><span className="mono">{p.trackingCode}</span> · {p.recipient.name}, {p.recipient.city}</span>
                  </label>
                ))}
                <button className="btn" type="submit">Load ticked parcels</button>
              </form>
            )}
          </section>
        )}
      </main>
    </>
  );
}
