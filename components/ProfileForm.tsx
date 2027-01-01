"use client";

import { useActionState } from "react";
import { saveProfile, type ProfileState } from "@/app/actions/profile.ts";
import { SubmitButton } from "./SubmitButton.tsx";
import { DOCUMENT_KINDS, LANES, VEHICLE_TYPES, type CarrierProfile } from "@/lib/types.ts";

export function ProfileForm({ profile, submitLabel }: { profile: CarrierProfile | null; submitLabel: string }) {
  const [state, action] = useActionState<ProfileState, FormData>(saveProfile, {});
  const vehicles = [0, 1, 2].map((i) => profile?.vehicles[i]);

  return (
    <form action={action}>
      {state.error && <p className="alert" role="alert">{state.error}</p>}

      <fieldset>
        <legend>Your business</legend>
        <div className="grid2">
          <label>
            Business or trading name
            <input id="businessName" name="businessName" defaultValue={profile?.businessName} placeholder="Moyo Cross-Border Transport" required />
          </label>
          <label>
            Your name
            <input id="contactName" name="contactName" defaultValue={profile?.contactName} placeholder="Tendai Moyo" required />
          </label>
        </div>
        <label>
          Where you collect parcels
          <input id="homeBase" name="homeBase" defaultValue={profile?.homeBase} placeholder="Park Station, Johannesburg" />
        </label>
      </fieldset>

      <fieldset>
        <legend>Routes you run</legend>
        {LANES.map((l) => (
          <label className="check" key={l.id}>
            <input type="checkbox" name="lanes" value={l.id} id={`lane-${l.id}`} defaultChecked={profile?.lanes.includes(l.id)} style={{ width: "auto" }} />
            {l.label}
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>Vehicles</legend>
        <p className="muted small">Add up to three. Only the registration is required.</p>
        {vehicles.map((v, i) => (
          <div className="grid2" key={i}>
            <label>
              Registration {i === 0 ? "" : "(optional)"}
              <input id={`vehicle-${i}-reg`} name={`vehicle.${i}.registration`} defaultValue={v?.registration} placeholder="ABC 1234" required={i === 0} />
            </label>
            <label>
              Type
              <select id={`vehicle-${i}-type`} name={`vehicle.${i}.type`} defaultValue={v?.type ?? VEHICLE_TYPES[2]}>
                {VEHICLE_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select>
            </label>
            <label>
              Load capacity (kg)
              <input id={`vehicle-${i}-cap`} name={`vehicle.${i}.capacityKg`} inputMode="numeric" defaultValue={v?.capacityKg ?? ""} placeholder="8000" />
            </label>
          </div>
        ))}
      </fieldset>

      <fieldset>
        <legend>Papers</legend>
        <p className="muted small">Add the number and expiry date of each document you hold. We remind you before anything expires, and customers see that you are compliant.</p>
        {DOCUMENT_KINDS.map((k) => {
          const doc = profile?.documents.find((d) => d.kind === k.id);
          return (
            <div className="grid2" key={k.id}>
              <label>
                {k.label}
                <input id={`doc-${k.id}-number`} name={`doc.${k.id}.number`} defaultValue={doc?.number} placeholder="Number" />
              </label>
              <label>
                Expires on
                <input id={`doc-${k.id}-exp`} name={`doc.${k.id}.expiresOn`} type="date" defaultValue={doc?.expiresOn ?? ""} />
              </label>
            </div>
          );
        })}
      </fieldset>

      <SubmitButton pendingText="Saving…">{submitLabel}</SubmitButton>
    </form>
  );
}
