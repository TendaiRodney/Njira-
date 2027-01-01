import { currentUser } from "@/lib/session.ts";
import { readPhoto } from "@/lib/uploads.ts";
import { listParcels } from "@/lib/store.ts";

// Delivery photos are private to the carrier whose parcel they belong to.
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const user = await currentUser();
  if (!user) return new Response("Sign in to view this photo.", { status: 401 });
  const { name } = await params;
  const owns = (await listParcels(user.id)).some((p) => p.pod?.photo === name);
  if (!owns) return new Response("Not found", { status: 404 });
  const photo = await readPhoto(name);
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(photo.data), {
    headers: { "content-type": photo.type, "cache-control": "private, max-age=3600" },
  });
}
