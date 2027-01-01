import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

// Delivery photos. In production they go to a private Supabase Storage bucket (created on
// first upload); in development they are written to data/uploads.

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const BUCKET = process.env.SUPABASE_PHOTO_BUCKET ?? "delivery-photos";

function supabase() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  // New-style secret keys (sb_secret_…) go in the apikey header only; legacy service_role JWTs also as a bearer token.
  const headers: Record<string, string> = { apikey: key };
  if (!key.startsWith("sb_")) headers.authorization = `Bearer ${key}`;
  return { url, headers };
}

function dir() {
  return path.join(path.dirname(process.env.NJIRA_DATA_FILE ?? path.join(/* turbopackIgnore: true */ process.cwd(), "data", "db.json")), "uploads");
}

async function uploadToSupabase(sb: { url: string; headers: Record<string, string> }, name: string, data: Buffer, type: string) {
  const put = () =>
    fetch(`${sb.url}/storage/v1/object/${BUCKET}/${name}`, {
      method: "POST",
      headers: { ...sb.headers, "content-type": type, "x-upsert": "false" },
      body: new Uint8Array(data),
    });
  let res = await put();
  if (!res.ok && (res.status === 404 || res.status === 400) && /bucket/i.test(await res.clone().text())) {
    // First photo ever: make the private bucket, then try again.
    await fetch(`${sb.url}/storage/v1/bucket`, {
      method: "POST",
      headers: { ...sb.headers, "content-type": "application/json" },
      body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false, file_size_limit: MAX_PHOTO_BYTES, allowed_mime_types: Object.keys(TYPES) }),
    });
    res = await put();
  }
  if (!res.ok) throw new Error(`Photo upload failed (${res.status}): ${await res.text()}`);
}

export async function savePhoto(file: File): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  const ext = TYPES[file.type];
  if (!ext) return { ok: false, error: "The photo must be a JPEG, PNG or WebP image." };
  if (file.size > MAX_PHOTO_BYTES) return { ok: false, error: "The photo is too large (over 5 MB)." };
  const name = `${randomUUID()}.${ext}`;
  const data = Buffer.from(await file.arrayBuffer());
  const sb = supabase();
  if (sb) {
    try {
      await uploadToSupabase(sb, name, data, file.type);
    } catch (e) {
      console.error("[njira:uploads]", e);
      return { ok: false, error: "The photo couldn't be saved. Check the connection and try again." };
    }
  } else {
    await fs.mkdir(dir(), { recursive: true });
    await fs.writeFile(path.join(dir(), name), data);
  }
  return { ok: true, name };
}

export async function readPhoto(name: string): Promise<{ data: Buffer; type: string } | null> {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(name)) return null;
  const ext = name.split(".").pop()!;
  const type = Object.entries(TYPES).find(([, e]) => e === ext)![0];
  const sb = supabase();
  try {
    if (sb) {
      const res = await fetch(`${sb.url}/storage/v1/object/${BUCKET}/${name}`, { headers: sb.headers });
      if (!res.ok) return null;
      return { data: Buffer.from(await res.arrayBuffer()), type };
    }
    return { data: await fs.readFile(path.join(dir(), name)), type };
  } catch {
    return null;
  }
}
