import { currentUser } from "@/lib/session.ts";
import { readPhoto } from "@/lib/uploads.ts";

// Delivery photos are private to the signed-in carrier.
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  if (!(await currentUser())) return new Response("Sign in to view this photo.", { status: 401 });
  const photo = await readPhoto((await params).name);
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(photo.data), {
    headers: { "content-type": photo.type, "cache-control": "private, max-age=3600" },
  });
}
