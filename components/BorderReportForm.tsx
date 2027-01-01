"use client";

import { useActionState, useEffect, useRef } from "react";
import { reportBorderAction, type BorderFormState } from "@/app/actions/border.ts";
import { SubmitButton } from "./SubmitButton.tsx";
import { DIRECTIONS } from "@/lib/types.ts";

export function BorderReportForm() {
  const [state, action] = useActionState<BorderFormState, FormData>(reportBorderAction, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.saved) ref.current?.reset();
  }, [state.saved]);
  return (
    <form action={action} ref={ref}>
      {state.error && <p className="alert" role="alert">{state.error}</p>}
      {state.saved && <p className="success">Thanks. Your report is live for other drivers.</p>}
      <label>
        Direction
        <select id="direction" name="direction" defaultValue="northbound">
          {DIRECTIONS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
        </select>
      </label>
      <div className="grid2">
        <label>
          Expected wait to get through (hours)
          <input id="waitHours" name="waitHours" inputMode="decimal" placeholder="8" required />
        </label>
        <label>
          Truck queue length (km, optional)
          <input id="queueKm" name="queueKm" inputMode="decimal" placeholder="3" />
        </label>
      </div>
      <label>
        Anything others should know (optional)
        <input id="note" name="note" maxLength={200} placeholder="ZIMRA system slow, scanner down at lane 2" />
      </label>
      <SubmitButton pendingText="Sending…">Send report</SubmitButton>
    </form>
  );
}
