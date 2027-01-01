"use client";

import { useActionState } from "react";
import { createTripAction, type TripFormState } from "@/app/actions/trips.ts";
import { SubmitButton } from "./SubmitButton.tsx";
import { LANES, type CarrierProfile } from "@/lib/types.ts";

export function NewTripForm({ carrier, today }: { carrier: CarrierProfile; today: string }) {
  const [state, action] = useActionState<TripFormState, FormData>(createTripAction, {});
  const lanes = LANES.filter((l) => carrier.lanes.includes(l.id));
  return (
    <form action={action}>
      {state.error && <p className="alert" role="alert">{state.error}</p>}
      <div className="grid2">
        <label>
          Route
          <select id="lane" name="lane" defaultValue={lanes[0]?.id}>
            {(lanes.length ? lanes : LANES).map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </label>
        <label>
          Vehicle
          <select id="vehicle" name="vehicle">
            {carrier.vehicles.map((v) => <option key={v.registration} value={v.registration}>{v.registration} · {v.type}</option>)}
          </select>
        </label>
        <label>
          Departure date
          <input id="departureDate" name="departureDate" type="date" defaultValue={today} required />
        </label>
        <label>
          Driver
          <input id="driverName" name="driverName" placeholder={carrier.contactName} />
        </label>
      </div>
      <SubmitButton pendingText="Creating trip…">Start a trip</SubmitButton>
    </form>
  );
}
