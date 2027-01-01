import { redirect } from "next/navigation";
import { TopBar } from "@/components/TopBar.tsx";
import { normalizeTrackingCode } from "@/lib/codes.ts";

export const metadata = { title: "Track a parcel · Njira" };

async function lookup(form: FormData) {
  "use server";
  redirect(`/t/${normalizeTrackingCode(String(form.get("code") ?? ""))}`);
}

export default function TrackSearch() {
  return (
    <>
      <TopBar signedIn={false} />
      <main>
        <div className="card">
          <h1>Track a parcel</h1>
          <p className="muted">Type the code printed under the QR code on the label.</p>
          <form action={lookup}>
            <label>
              Tracking code
              <input id="code" name="code" className="mono" placeholder="NJ-7KQ4XM" autoCapitalize="characters" required />
            </label>
            <button className="btn block" type="submit">Track</button>
          </form>
        </div>
      </main>
    </>
  );
}
