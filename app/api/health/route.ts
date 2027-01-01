import { findUserById } from "@/lib/store.ts";

export const dynamic = "force-dynamic";

// Used by the host to check the app is up and can reach its database.
export async function GET() {
  try {
    await findUserById("00000000-0000-0000-0000-000000000000");
    return Response.json({ ok: true });
  } catch (e) {
    console.error("[njira:health]", e);
    return Response.json({ ok: false }, { status: 503 });
  }
}
