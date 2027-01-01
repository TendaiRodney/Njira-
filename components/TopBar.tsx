import Link from "next/link";
import { signOut } from "@/app/actions/auth.ts";

export function TopBar({ signedIn = true }: { signedIn?: boolean }) {
  return (
    <header className="topbar">
      <Link href={signedIn ? "/dashboard" : "/"} className="brand">NJIRA</Link>
      {signedIn ? (
        <nav>
          <Link href="/dashboard">Parcels</Link>
          <Link href="/trips">Trips</Link>
          <Link href="/scan">Scan</Link>
          <Link href="/border">Border</Link>
          <Link href="/payments">Money</Link>
          <Link href="/profile">Profile</Link>
          <form action={signOut}>
            <button className="linkbtn" type="submit">Sign out</button>
          </form>
        </nav>
      ) : (
        <nav>
          <Link href="/t">Track a parcel</Link>
        </nav>
      )}
    </header>
  );
}
