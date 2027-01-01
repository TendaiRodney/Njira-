import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

// Mock file storage for delivery photos. Moves to Supabase Storage later.
function dir() {
  return path.join(path.dirname(process.env.NJIRA_DATA_FILE ?? path.join(/* turbopackIgnore: true */ process.cwd(), "data", "db.json")), "uploads");
}

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export async function savePhoto(file: File): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  const ext = TYPES[file.type];
  if (!ext) return { ok: false, error: "The photo must be a JPEG, PNG or WebP image." };
  if (file.size > MAX_PHOTO_BYTES) return { ok: false, error: "The photo is too large (over 5 MB)." };
  await fs.mkdir(dir(), { recursive: true });
  const name = `${randomUUID()}.${ext}`;
  await fs.writeFile(path.join(dir(), name), Buffer.from(await file.arrayBuffer()));
  return { ok: true, name };
}

export async function readPhoto(name: string): Promise<{ data: Buffer; type: string } | null> {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(name)) return null;
  try {
    const data = await fs.readFile(path.join(dir(), name));
    const ext = name.split(".").pop()!;
    const type = Object.entries(TYPES).find(([, e]) => e === ext)![0];
    return { data, type };
  } catch {
    return null;
  }
}
