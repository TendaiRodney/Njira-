import type { OutboundMessage } from "./types.ts";

export function messagePill(m: OutboundMessage): { cls: string; label: string } {
  if (m.provider === "test") return { cls: "expiring", label: "Test only" };
  switch (m.status) {
    case "queued": return { cls: "expiring", label: m.attempts > 0 ? "Retrying" : "Waiting" };
    case "sent": return { cls: "status", label: "Sent" };
    case "delivered": return { cls: "ok", label: "Delivered" };
    case "read": return { cls: "ok", label: "Read" };
    case "failed": return { cls: "expired", label: "Not delivered" };
  }
}
