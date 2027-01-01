import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session.ts";
import { getCarrier } from "@/lib/store.ts";
import { TopBar } from "@/components/TopBar.tsx";
import { ProfileForm } from "@/components/ProfileForm.tsx";

export const metadata = { title: "Set up your profile · Njira" };

export default async function Onboarding() {
  const user = await requireUser();
  if (await getCarrier(user.id)) redirect("/dashboard");
  return (
    <>
      <TopBar />
      <main>
        <div>
          <span className="eyebrow">Step 1 of 1</span>
          <h1>Set up your carrier profile</h1>
          <p className="muted">This takes about two minutes. You can change it any time.</p>
        </div>
        <ProfileForm profile={null} submitLabel="Save and start taking parcels" />
      </main>
    </>
  );
}
