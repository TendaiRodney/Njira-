// Shared setup for tests that touch storage. Uses Postgres when DATABASE_URL is set
// (npm run test:pg), otherwise a fresh JSON file.
import { after } from "node:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

if (!process.env.DATABASE_URL) process.env.NJIRA_DATA_FILE = path.join(mkdtempSync(path.join(tmpdir(), "njira-")), "db.json");

export const store = await import("../lib/store.ts");
const pg = await import("../lib/store-pg.ts");
after(() => pg.closeDb());

let n = 0;
/** Creates a user with a carrier profile and returns the carrier id. */
export async function newCarrier(name = "Test Carrier"): Promise<string> {
  const phone = `+26377${String(process.pid % 1000).padStart(3, "0")}${String(n++).padStart(4, "0")}`;
  const user = await store.findOrCreateUserByPhone(phone);
  await store.upsertCarrier({ userId: user.id, businessName: name, contactName: "T", homeBase: "", lanes: ["JNB-BYO"], vehicles: [], documents: [] });
  return user.id;
}
