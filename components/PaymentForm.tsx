"use client";

import { useActionState, useEffect, useRef } from "react";
import { recordPaymentAction, type PaymentFormState } from "@/app/actions/payments.ts";
import { SubmitButton } from "./SubmitButton.tsx";
import { CURRENCIES, type Currency } from "@/lib/money.ts";
import { PAYMENT_METHODS } from "@/lib/types.ts";

export function PaymentForm({ parcelId, balance, currency }: { parcelId: string; balance: string; currency: Currency }) {
  const [state, action] = useActionState<PaymentFormState, FormData>(recordPaymentAction.bind(null, parcelId), {});
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.saved) formRef.current?.reset();
  }, [state.saved]);
  return (
    <form action={action} ref={formRef}>
      {state.error && <p className="alert" role="alert">{state.error}</p>}
      {state.saved && <p className="success">Payment recorded.</p>}
      <div className="grid2">
        <label>Amount<input id="amount" name="amount" inputMode="decimal" defaultValue={balance} required /></label>
        <label>
          Currency
          <select id="pay-currency" name="currency" defaultValue={currency}>
            {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>
          Paid by
          <select id="method" name="method" defaultValue="cash">
            {PAYMENT_METHODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </label>
        <label>Reference (optional)<input id="reference" name="reference" placeholder="EcoCash or bank reference" /></label>
      </div>
      <label className="check">
        <input type="checkbox" name="settlesFee" id="settlesFee" style={{ width: "auto" }} />
        This settles the fee (tick when paid in full in another currency)
      </label>
      <SubmitButton pendingText="Saving…">Record payment</SubmitButton>
    </form>
  );
}
