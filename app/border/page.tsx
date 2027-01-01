import { requireCarrier } from "@/lib/session.ts";
import { listBorderReports } from "@/lib/store.ts";
import { estimateWait, formatHours, isMonthEndPeak } from "@/lib/border.ts";
import { DIRECTIONS } from "@/lib/types.ts";
import { TopBar } from "@/components/TopBar.tsx";
import { BorderReportForm } from "@/components/BorderReportForm.tsx";

export const metadata = { title: "Beitbridge queue · Njira" };
export const dynamic = "force-dynamic";

function ago(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  return `${Math.round(min / 60)} h ago`;
}

export default async function BorderPage() {
  await requireCarrier();
  const reports = await listBorderReports("beitbridge");
  const peak = isMonthEndPeak(new Date(new Date().toLocaleString("en-US", { timeZone: "Africa/Harare" })));
  return (
    <>
      <TopBar />
      <main>
        <div>
          <span className="eyebrow">Live from drivers</span>
          <h1>Beitbridge queue</h1>
          <p className="muted">Reports from Njira drivers in the last six hours. Send yours when you join or clear the queue.</p>
        </div>
        {peak && <p className="notice">It's month-end. Beitbridge is usually at its slowest now, often 24 to 72 hours for trucks.</p>}
        <div className="grid2">
          {DIRECTIONS.map((d) => {
            const e = estimateWait(reports, d.id);
            return (
              <div className="stat" key={d.id}>
                <span className="muted small">{d.label}</span>
                <b>{e.medianHours === null ? "No reports" : formatHours(e.medianHours)}</b>
                <span className="small muted">
                  {e.reports === 0
                    ? "No driver has reported in the last six hours."
                    : `Typical wait from ${e.reports} report${e.reports === 1 ? "" : "s"}, latest ${ago(e.latestAt!)}${e.confidence === "low" ? ". Few reports, treat as rough." : ""}`}
                </span>
              </div>
            );
          })}
        </div>
        <section className="card">
          <h2>Report the queue</h2>
          <BorderReportForm />
        </section>
        <section className="card">
          <h2>Last 24 hours</h2>
          {reports.length === 0 ? (
            <p className="muted">No reports yet today.</p>
          ) : (
            <ul className="list small">
              {reports.map((r) => (
                <li key={r.id} style={{ padding: "8px 0" }}>
                  <b>{formatHours(r.waitHours)}</b>
                  {r.queueKm !== null && <> · {r.queueKm} km queue</>}
                  {" · "}{DIRECTIONS.find((d) => d.id === r.direction)?.label}
                  <span className="muted"> · {ago(r.createdAt)}</span>
                  {r.note && <><br />{r.note}</>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
