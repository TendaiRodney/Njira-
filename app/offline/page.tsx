import Link from "next/link";

export const metadata = { title: "Offline · Njira" };

export default function Offline() {
  return (
    <main>
      <div className="card">
        <span className="eyebrow">No connection</span>
        <h1>You're offline</h1>
        <p>This page hasn't been saved on your phone yet. Pages you opened recently still work, and the Scan page keeps scans and sends them when you are back online.</p>
        <div className="row">
          <Link className="btn" href="/scan">Open Scan</Link>
          <Link className="btn secondary" href="/dashboard">Try again</Link>
        </div>
      </div>
    </main>
  );
}
