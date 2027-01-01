import Link from "next/link";
import { requireCarrier } from "@/lib/session.ts";
import { listMessages } from "@/lib/store.ts";
import { formatPhone } from "@/lib/phone.ts";
import { TopBar } from "@/components/TopBar.tsx";
import { messagePill } from "@/lib/messageStatus.ts";

export const metadata = { title: "Messages · Njira" };

export default async function MessagesPage() {
  const { user } = await requireCarrier();
  const messages = await listMessages(user.id, 200);
  const testOnly = process.env.MESSAGE_PROVIDER !== "whatsapp";
  return (
    <>
      <TopBar />
      <main>
        <div>
          <span className="eyebrow">Updates to senders and recipients</span>
          <h1>Messages</h1>
        </div>
        {testOnly && (
          <p className="notice">
            WhatsApp isn't switched on yet. Njira writes every update it would send, so you can check the wording. Nothing reaches phones until the WhatsApp settings are added.
          </p>
        )}
        <section className="card">
          {messages.length === 0 ? (
            <p className="muted">No messages yet. They appear when you take in a parcel or it moves.</p>
          ) : (
            <ul className="list small">
              {messages.map((m) => (
                <li key={m.id} style={{ padding: "10px 0" }}>
                  <span className="muted">To {formatPhone(m.to)} · {new Date(m.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Harare" })} · </span>
                  <span className={`pill ${messagePill(m).cls}`}>{messagePill(m).label}</span>
                  <br />{m.body}
                  {m.error && <><br /><span className="alert small">{m.error}</span></>}
                  <br /><Link href={`/parcels/${m.parcelId}`} className="small">Open parcel</Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </>
  );
}
