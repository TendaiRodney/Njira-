"use client";

import { useActionState } from "react";
import { createParcelAction, type ParcelFormState } from "@/app/actions/parcels.ts";
import { SubmitButton } from "./SubmitButton.tsx";
import { CURRENCIES } from "@/lib/money.ts";
import { PAYMENT_METHODS } from "@/lib/types.ts";
import { useState } from "react";

const CITIES = ["Bulawayo", "Harare", "Gweru", "Masvingo", "Mutare", "Kwekwe", "Plumtree", "Gwanda", "Beitbridge", "Victoria Falls"];

export function ParcelForm() {
  const [state, action] = useActionState<ParcelFormState, FormData>(createParcelAction, {});
  const [paid, setPaid] = useState(true);
  return (
    <form action={action}>
      {state.error && <p className="alert" role="alert">{state.error}</p>}

      <fieldset>
        <legend>Sender (in South Africa)</legend>
        <div className="grid2">
          <label>Name<input id="senderName" name="senderName" required /></label>
          <label>Phone<input id="senderPhone" name="senderPhone" type="tel" inputMode="tel" placeholder="082 123 4567" required /></label>
        </div>
      </fieldset>

      <fieldset>
        <legend>Recipient (in Zimbabwe)</legend>
        <div className="grid2">
          <label>Name<input id="recipientName" name="recipientName" required /></label>
          <label>Phone<input id="recipientPhone" name="recipientPhone" type="tel" inputMode="tel" placeholder="077 123 4567" required /></label>
          <label>
            Town or city
            <input id="recipientCity" name="recipientCity" list="cities" required />
            <datalist id="cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
          </label>
          <label>Address or collection point (optional)<input id="recipientAddress" name="recipientAddress" /></label>
        </div>
      </fieldset>

      <fieldset>
        <legend>What is being sent</legend>
        <label>
          Contents
          <textarea id="description" name="description" rows={2} placeholder="2 x 10 kg mealie meal, 5 L cooking oil, bath soap" required />
        </label>
        <div className="grid2">
          <label>Pieces<input id="pieces" name="pieces" inputMode="numeric" defaultValue="1" required /></label>
          <label>Weight (kg, optional)<input id="weightKg" name="weightKg" inputMode="decimal" placeholder="25" /></label>
        </div>
        <div className="grid2">
          <label>
            Declared value (for customs)
            <input id="declaredValue" name="declaredValue" inputMode="decimal" placeholder="120" required />
          </label>
          <label>
            Currency
            <select id="declaredCurrency" name="declaredCurrency" defaultValue="ZAR">
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        <p className="muted small">Declare the real value. ZIMRA checks consolidated loads, and a wrong value can hold up the whole truck.</p>
      </fieldset>

      <fieldset>
        <legend>Your fee</legend>
        <div className="grid2">
          <label>Amount<input id="fee" name="fee" inputMode="decimal" placeholder="350" required /></label>
          <label>
            Currency
            <select id="feeCurrency" name="feeCurrency" defaultValue="ZAR">
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
        </div>
        <label className="check"><input type="radio" name="payment" value="paid" checked={paid} onChange={() => setPaid(true)} style={{ width: "auto" }} /> Paid now</label>
        <label className="check"><input type="radio" name="payment" value="collect" checked={!paid} onChange={() => setPaid(false)} style={{ width: "auto" }} /> Recipient pays on delivery</label>
        {paid && (
          <div className="grid2">
            <label>
              Paid by
              <select id="paidMethod" name="paidMethod" defaultValue="cash">
                {PAYMENT_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
              </select>
            </label>
            <label>Reference (optional)<input id="paidReference" name="paidReference" placeholder="EcoCash or bank reference" /></label>
          </div>
        )}
      </fieldset>

      <SubmitButton pendingText="Creating label…">Save and print label</SubmitButton>
    </form>
  );
}
