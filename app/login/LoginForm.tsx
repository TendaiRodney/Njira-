"use client";

import { useActionState } from "react";
import { loginStep, type LoginState } from "@/app/actions/auth.ts";
import { SubmitButton } from "@/components/SubmitButton.tsx";

const initial: LoginState = { step: "phone" };

export function LoginForm() {
  const [state, action] = useActionState(loginStep, initial);

  if (state.step === "phone") {
    return (
      <form action={action}>
        <input type="hidden" name="intent" value="request" />
        {state.error && <p className="alert" role="alert">{state.error}</p>}
        <div className="grid2">
          <label>
            Country
            <select name="country" id="country" defaultValue="ZW">
              <option value="ZW">Zimbabwe (+263)</option>
              <option value="ZA">South Africa (+27)</option>
            </select>
          </label>
          <label>
            Mobile number
            <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="077 123 4567" required />
          </label>
        </div>
        <SubmitButton pendingText="Sending code…">Send me a code</SubmitButton>
      </form>
    );
  }

  return (
    <form action={action}>
      <input type="hidden" name="intent" value="verify" />
      <input type="hidden" name="phone" value={state.phone} />
      <p>
        Enter the code we sent to <b className="mono">{state.phone}</b> on WhatsApp.
      </p>
      {state.devCode && (
        <p className="notice small">
          Test mode: WhatsApp sending is not switched on, so your code is <b className="mono">{state.devCode}</b>.
        </p>
      )}
      {state.error && <p className="alert" role="alert">{state.error}</p>}
      <label>
        Six-digit code
        <input id="code" name="code" className="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" required autoFocus />
      </label>
      <SubmitButton pendingText="Checking…">Sign in</SubmitButton>
      <a href="/login" className="small">Use a different number</a>
    </form>
  );
}
