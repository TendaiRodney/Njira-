import { requireCarrier } from "@/lib/session.ts";
import { listTrips } from "@/lib/store.ts";
import { TopBar } from "@/components/TopBar.tsx";
import { Scanner } from "@/components/Scanner.tsx";

export const metadata = { title: "Scan · Njira" };

export default async function ScanPage({ searchParams }: { searchParams: Promise<{ trip?: string; status?: string }> }) {
  const { user } = await requireCarrier();
  const { trip, status } = await searchParams;
  const trips = (await listTrips(user.id)).filter((t) => t.status === "loading").map((t) => ({ id: t.id, reference: t.reference }));
  return (
    <>
      <TopBar />
      <main>
        <div>
          <span className="eyebrow">Scan labels</span>
          <h1>Scan</h1>
          <p className="muted">Pick what is happening, then point the camera at each label. Recipients see every step on their tracking page.</p>
        </div>
        <Scanner trips={trips} initialTrip={trip} initialStatus={status} />
      </main>
    </>
  );
}
