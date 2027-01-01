import "server-only";
import { markMessage, takeQueuedMessages, type SendOutcome } from "./store.ts";
import { authCodePayload, postMessage, templatePayload, whatsappConfig } from "./whatsapp.ts";
import type { OutboundMessage } from "./types.ts";

/**
 * Anything that can deliver a parcel message. Choose with MESSAGE_PROVIDER:
 *   test      (default) logs messages and shows them on the Messages page only
 *   whatsapp  sends approved templates through Meta's WhatsApp Cloud API
 */
export interface MessageSender {
  name: string;
  send(m: OutboundMessage): Promise<SendOutcome>;
  /** Sends a sign-in code. Returns false if this sender can't, so the caller can fall back. */
  sendLoginCode(to: string, code: string): Promise<boolean>;
}

const testSender: MessageSender = {
  name: "test",
  async send(m) {
    console.log(`[njira:test-sender] to ${m.to}: ${m.body}`);
    return { ok: true, provider: "test" };
  },
  async sendLoginCode() {
    return false;
  },
};

function whatsappSender(): MessageSender {
  const cfg = whatsappConfig();
  if (!cfg) throw new Error("MESSAGE_PROVIDER=whatsapp needs WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID.");
  return {
    name: "whatsapp",
    async send(m) {
      if (!m.template) return { ok: false, provider: "whatsapp", error: "Message has no WhatsApp template." };
      const r = await postMessage(cfg, templatePayload(m.to, m.template, cfg.language));
      return r.ok ? { ok: true, provider: "whatsapp", providerMessageId: r.id } : { ok: false, provider: "whatsapp", error: r.error, retry: r.retry };
    },
    async sendLoginCode(to, code) {
      const name = process.env.WHATSAPP_AUTH_TEMPLATE ?? "njira_login_code";
      const r = await postMessage(cfg, authCodePayload(to, code, name, cfg.language));
      if (!r.ok) console.error(`[njira:whatsapp] sign-in code to ${to} failed: ${r.error}`);
      return r.ok;
    },
  };
}

export function sender(): MessageSender {
  return process.env.MESSAGE_PROVIDER === "whatsapp" ? whatsappSender() : testSender;
}

let running: Promise<void> | null = null;

/** Sends everything in the outbox. Safe to call after every change; runs one batch at a time. */
export function dispatchOutbox(): Promise<void> {
  running ??= (async () => {
    try {
      const s = sender();
      for (const m of await takeQueuedMessages()) {
        const r = await s.send(m).catch((e: unknown): SendOutcome => ({ ok: false, provider: s.name, error: String(e), retry: true }));
        await markMessage(m.id, r);
      }
    } catch (e) {
      console.error("[njira:messaging]", e);
    } finally {
      running = null;
    }
  })();
  return running;
}
