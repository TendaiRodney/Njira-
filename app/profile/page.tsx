import { requireCarrier } from "@/lib/session.ts";
import { formatPhone } from "@/lib/phone.ts";
import { TopBar } from "@/components/TopBar.tsx";
import { ProfileForm } from "@/components/ProfileForm.tsx";

export const metadata = { title: "Profile · Njira" };

export default async function Profile() {
  const { user, carrier } = await requireCarrier();
  return (
    <>
      <TopBar />
      <main>
        <div>
          <h1>Your profile</h1>
          <p className="muted">Signed in as <span className="mono">{formatPhone(user.phone)}</span></p>
        </div>
        <ProfileForm profile={carrier} submitLabel="Save changes" />
      </main>
    </>
  );
}
