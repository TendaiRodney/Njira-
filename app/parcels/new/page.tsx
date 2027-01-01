import { requireCarrier } from "@/lib/session.ts";
import { TopBar } from "@/components/TopBar.tsx";
import { ParcelForm } from "@/components/ParcelForm.tsx";

export const metadata = { title: "New parcel · Njira" };

export default async function NewParcel() {
  await requireCarrier();
  return (
    <>
      <TopBar />
      <main>
        <div>
          <span className="eyebrow">Parcel intake</span>
          <h1>New parcel</h1>
        </div>
        <ParcelForm />
      </main>
    </>
  );
}
