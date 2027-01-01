"use client";

import { useActionState, useState } from "react";
import { deliverAction, type DeliveryState } from "@/app/actions/delivery.ts";
import { SubmitButton } from "./SubmitButton.tsx";

/** Shrinks a phone photo to at most 1280 px so it uploads quickly on mobile data. */
async function shrink(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.75));
    return blob ? new File([blob], "delivery.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

export function DeliverForm({ parcelId, collect, feeText, hasPin }: { parcelId: string; collect: boolean; feeText: string; hasPin: boolean }) {
  const [state, action] = useActionState<DeliveryState, FormData>(deliverAction.bind(null, parcelId), {});
  const [noPin, setNoPin] = useState(!hasPin);
  const [photoNote, setPhotoNote] = useState("");

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return setPhotoNote("");
    const small = await shrink(file);
    const dt = new DataTransfer();
    dt.items.add(small);
    input.files = dt.files;
    setPhotoNote(`Photo ready (${Math.round(small.size / 1024)} KB)`);
  }

  return (
    <form action={action}>
      {state.error && <p className="alert" role="alert">{state.error}</p>}
      <label>
        Collected by
        <input id="receivedBy" name="receivedBy" placeholder="Name of the person collecting" required />
      </label>
      {hasPin && !noPin && (
        <label>
          Delivery PIN from the recipient
          <input id="pin" name="pin" className="otp" inputMode="numeric" maxLength={4} pattern="\d{4}" placeholder="••••" required />
        </label>
      )}
      {hasPin && (
        <label className="check">
          <input type="checkbox" name="noPin" id="noPin" checked={noPin} onChange={(e) => setNoPin(e.target.checked)} style={{ width: "auto" }} />
          Recipient doesn't have the PIN (photo required)
        </label>
      )}
      <label>
        Photo of the recipient with the parcel {noPin ? "(required)" : "(optional)"}
        <input id="photo" name="photo" type="file" accept="image/*" capture="environment" onChange={onPhoto} required={noPin} />
        {photoNote && <span className="small muted">{photoNote}</span>}
      </label>
      {collect && (
        <label className="check">
          <input type="checkbox" name="cashCollected" id="cashCollected" style={{ width: "auto" }} />
          I collected {feeText}
        </label>
      )}
      <SubmitButton pendingText="Saving…">Confirm delivery</SubmitButton>
    </form>
  );
}
