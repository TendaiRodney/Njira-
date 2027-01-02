import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session.ts";
import { TopBar } from "@/components/TopBar.tsx";
import { LoginForm } from "./LoginForm.tsx";
import { ServiceWorker } from "@/components/ServiceWorker.tsx";

export const metadata = { title: "Sign in · Njira" };

export default async function LoginPage() {
  if (await currentUser()) redirect("/dashboard");
  return (
    <>
      <TopBar signedIn={false} />
      <main>
        <div className="card">
          <span className="eyebrow">For carriers and omalayitsha</span>
          <h1>Sign in with your phone</h1>
          <p className="muted">We send a six-digit code to your WhatsApp. No password to remember.</p>
          <LoginForm />
        </div>
        <ServiceWorker clearPages />
      </main>
    </>
  );
}
