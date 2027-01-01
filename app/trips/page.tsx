import Link from "next/link";
import { requireCarrier } from "@/lib/session.ts";
import { listTrips } from "@/lib/store.ts";
import { laneLabel, tripStatusLabel } from "@/lib/types.ts";
import { TopBar } from "@/components/TopBar.tsx";
import { NewTripForm } from "@/components/NewTripForm.tsx";

export const metadata = { title: "Trips · Njira" };

export default async function TripsPage() {
  const { user, carrier } = await requireCarrier();
  const trips = await listTrips(user.id);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" });
  return (
    <>
      <TopBar />
      <main>
        <div>
          <span className="eyebrow">Loads and manifests</span>
          <h1>Trips</h1>
        </div>
        <section className="card">
          <h2>New trip</h2>
          <p className="muted small">Start a trip, load parcels onto it, then print the manifest for the border.</p>
          <NewTripForm carrier={carrier} today={today} />
        </section>
        <section className="card">
          <h2>Your trips</h2>
          {trips.length === 0 ? (
            <p className="muted">No trips yet.</p>
          ) : (
            <ul className="list">
              {trips.map((t) => (
                <li key={t.id}>
                  <Link href={`/trips/${t.id}`}>
                    <span style={{ minWidth: 0 }}>
                      <b className="mono">{t.reference}</b>
                      <br />
                      <span className="small muted">{laneLabel(t.lane)} · {t.departureDate}</span>
                    </span>
                    <span style={{ textAlign: "right" }}>
                      <span className="pill status">{tripStatusLabel(t.status)}</span>
                      <br />
                      <span className="small muted">{t.parcelCount} parcel{t.parcelCount === 1 ? "" : "s"}</span>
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
