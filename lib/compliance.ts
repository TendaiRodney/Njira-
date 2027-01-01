import { DOCUMENT_KINDS, type CarrierProfile, type DocumentKind } from "./types.ts";

export type DocState = "ok" | "expiring" | "expired" | "missing";

export function documentState(profile: CarrierProfile, kind: DocumentKind, today = new Date()): DocState {
  const doc = profile.documents.find((d) => d.kind === kind);
  if (!doc || !doc.number) return "missing";
  if (!doc.expiresOn) return "ok";
  const days = (new Date(doc.expiresOn).getTime() - today.getTime()) / 86_400_000;
  if (days < 0) return "expired";
  if (days <= 30) return "expiring";
  return "ok";
}

export function complianceSummary(profile: CarrierProfile, today = new Date()) {
  const states = DOCUMENT_KINDS.map((k) => ({ ...k, state: documentState(profile, k.id, today) }));
  return {
    states,
    problems: states.filter((s) => s.state !== "ok"),
  };
}
