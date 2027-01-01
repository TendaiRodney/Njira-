import "server-only";
import { markMessage, takeQueuedMessages } from "./store.ts";

/**
 * Anything that can deliver a text to a phone number. Plug a real provider in here
 * (Africa's Talking, Twilio, the WhatsApp Cloud API) and choose it with MESSAGE_PROVIDER.
 */
export interface MessageSender {
  name: string;
  send(to: string, body: string): Promise<{ ok: true } | { ok: false; error: string }>;
}

/** Test sender: delivers nothing, logs the message, and marks it sent so the outbox shows what would go out. */
const testSender: MessageSender = {
  name: "test",
  async send(to, body) {
    console.log(`[njira:test-sender] to ${to}: ${body}`);
    return { ok: true };
  },
};

function sender(): MessageSender {
  switch (process.env.MESSAGE_PROVIDER ?? "test") {
    // case "africastalking": return africasTalkingSender;  // add when an account exists
    default:
      return testSender;
  }
}

let running: Promise<void> | null = null;

/** Sends everything in the outbox. Safe to call after every change; runs one batch at a time. */
export function dispatchOutbox(): Promise<void> {
  running ??= (async () => {
    try {
      const s = sender();
      for (const m of await takeQueuedMessages()) {
        const r = await s.send(m.to, m.body).catch((e: unknown) => ({ ok: false as const, error: String(e) }));
        await markMessage(m.id, r.ok ? { ok: true, provider: s.name } : { ok: false, provider: s.name, error: r.error });
      }
    } finally {
      running = null;
    }
  })();
  return running;
}
