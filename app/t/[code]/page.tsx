import Link from "next/link";
import { TopBar } from "@/components/TopBar.tsx";
import { getCarrier, getParcelByTrackingCode } from "@/lib/store.ts";
import { isTrackingCode, normalizeTrackingCode } from "@/lib/codes.ts";
import { PARCEL_STATUSES } from "@/lib/types.ts";

export const metadata = { title: "Parcel tracking · Njira" };

// Public page: shows progress only. No phone numbers, contents or values.
export default async function TrackPage({ params }: { params: Promise<{ code: string }> }) {
  const code = normalizeTrackingCode(decodeURIComponent((await params).code));
  const parcel = isTrackingCode(code) ? await getParcelByTrackingCode(code) : null;

  if (!parcel) {
    return (
      <>
        <TopBar signedIn={false} />
        <main>
          <div className="card">
            <h1>Parcel not found</h1>
            <p>We could not find <b className="mono">{code}</b>. Check the code on the label and try again.</p>
            <Link href="/t">Try another code</Link>
          </div>
        </main>
      </>
    );
  }

  const carrier = await getCarrier(parcel.carrierId);
  const reached = new Map(parcel.events.map((e) => [e.status, e.at]));
  const currentIndex = PARCEL_STATUSES.findIndex((s) => s.id === parcel.status);
  const firstName = parcel.recipient.name.split(/\s+/)[0];

  return (
    <>
      <TopBar signedIn={false} />
      <main>
        <div className="card">
          <span className="eyebrow mono">{parcel.trackingCode}</span>
          <h1>Parcel for {firstName} in {parcel.recipient.city}</h1>
          <p className="muted">Carried by {carrier?.businessName ?? "a Njira carrier"}</p>
        </div>
        <section className="card">
          <h2>Progress</h2>
          <ol className="timeline">
            {PARCEL_STATUSES.map((s, i) => {
              const at = reached.get(s.id);
              const cls = i < currentIndex ? "done" : i === currentIndex ? "current" : "";
              return (
                <li key={s.id} className={cls}>
                  <span>
                    <b style={{ fontWeight: cls ? 600 : 400 }} className={cls ? "" : "muted"}>{s.label}</b>
                    {at && (
                      <>
                        <br />
                        <span className="small muted">
                          {new Date(at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Harare" })}
                        </span>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      </main>
    </>
  );
}
