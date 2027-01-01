"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { scanAction, type ScanResult } from "@/app/actions/scan.ts";
import { SCAN_STATUSES } from "@/lib/status.ts";
import { statusLabel } from "@/lib/types.ts";

// BarcodeDetector is built into Chrome on Android; not yet in TypeScript's DOM types.
type Detector = { detect(src: HTMLVideoElement): Promise<{ rawValue: string }[]> };
declare global {
  interface Window {
    BarcodeDetector?: new (opts: { formats: string[] }) => Detector;
  }
}

type TripOption = { id: string; reference: string };
type Queued = { code: string; status: string; tripId: string; at: number };

const QUEUE_KEY = "njira-scan-queue";
function readQueue(): Queued[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]");
  } catch {
    return [];
  }
}
function writeQueue(q: Queued[]) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
  } catch {
    /* storage full or blocked: scans stay in memory for this visit */
  }
}

export function Scanner({ trips, initialTrip, initialStatus }: { trips: TripOption[]; initialTrip?: string; initialStatus?: string }) {
  const [result, action, pending] = useActionState<ScanResult | null, FormData>(scanAction, null);
  const [status, setStatus] = useState(initialStatus && [...SCAN_STATUSES].includes(initialStatus as never) ? initialStatus : "loaded");
  const [camera, setCamera] = useState<"off" | "on" | "unsupported" | "denied">("off");
  const [history, setHistory] = useState<ScanResult[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastRef = useRef<{ value: string; at: number }>({ value: "", at: 0 });
  const [queued, setQueued] = useState(0);
  const flushing = useRef(false);

  // Send scans saved while offline, oldest first, once the phone is back online.
  async function flush() {
    if (flushing.current || !navigator.onLine) return;
    flushing.current = true;
    try {
      let q = readQueue();
      while (q.length) {
        const item = q[0];
        const fd = new FormData();
        fd.set("code", item.code);
        fd.set("status", item.status);
        fd.set("tripId", item.tripId);
        let r: ScanResult;
        try {
          r = await scanAction(null, fd);
        } catch {
          break; // still no connection; try again later
        }
        setHistory((h) => [{ ...r, message: `Sent from offline: ${r.message}` }, ...h].slice(0, 30));
        q = q.slice(1);
        writeQueue(q);
        setQueued(q.length);
      }
    } finally {
      flushing.current = false;
    }
  }

  useEffect(() => {
    setQueued(readQueue().length);
    flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    if (navigator.onLine) return; // normal path: the form action sends it
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const code = String(fd.get("code") ?? "").trim();
    if (!code) return;
    const q = [...readQueue(), { code, status: String(fd.get("status") ?? ""), tripId: String(fd.get("tripId") ?? ""), at: Date.now() }];
    writeQueue(q);
    setQueued(q.length);
    setHistory((h) => [{ ok: true, message: `${code} saved on this phone. It will be sent when you are back online.`, at: Date.now() }, ...h].slice(0, 30));
    navigator.vibrate?.(80);
    if (codeRef.current) codeRef.current.value = "";
  }

  // Keep a running list of scans so the loader can see what went through.
  useEffect(() => {
    if (!result) return;
    setHistory((h) => [result, ...h].slice(0, 30));
    if (result.ok) navigator.vibrate?.(80);
    else navigator.vibrate?.([60, 60, 60]);
    if (codeRef.current && !codeRef.current.dataset.fromCamera) codeRef.current.value = "";
  }, [result]);

  useEffect(() => {
    if (camera !== "on") return;
    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | undefined;
    let stopped = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (stopped || !videoRef.current) return;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const detector = new window.BarcodeDetector!({ formats: ["qr_code"] });
        timer = setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          const found = await detector.detect(videoRef.current).catch(() => []);
          const value = found[0]?.rawValue;
          if (!value) return;
          const now = Date.now();
          // Ignore the same label for a few seconds while it is still in view.
          if (value === lastRef.current.value && now - lastRef.current.at < 4000) return;
          lastRef.current = { value, at: now };
          if (codeRef.current) {
            codeRef.current.value = value;
            codeRef.current.dataset.fromCamera = "1";
          }
          formRef.current?.requestSubmit();
        }, 350);
      } catch {
        setCamera("denied");
      }
    })();
    return () => {
      stopped = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [camera]);

  function startCamera() {
    if (!window.BarcodeDetector || !navigator.mediaDevices?.getUserMedia) setCamera("unsupported");
    else setCamera("on");
  }

  return (
    <div className="card">
      {queued > 0 && (
        <p className="notice small">
          {queued} scan{queued === 1 ? "" : "s"} waiting to send. They go automatically when the phone is back online.
        </p>
      )}
      <form ref={formRef} action={action} onSubmit={onSubmit}>
        <div className="grid2">
          <label>
            I am scanning parcels that are
            <select id="status" name="status" value={status} onChange={(e) => setStatus(e.target.value)}>
              {SCAN_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
            </select>
          </label>
          {status === "loaded" && (
            <label>
              Onto trip
              <select id="tripId" name="tripId" defaultValue={initialTrip ?? trips[0]?.id}>
                {trips.length === 0 && <option value="">No trips being loaded</option>}
                {trips.map((t) => <option key={t.id} value={t.id}>{t.reference}</option>)}
              </select>
            </label>
          )}
        </div>

        {camera === "on" ? (
          <>
            <video ref={videoRef} className="video" playsInline muted aria-label="Camera view" />
            <button type="button" className="btn secondary" onClick={() => setCamera("off")}>Stop camera</button>
          </>
        ) : (
          <button type="button" className="btn" onClick={startCamera}>Scan with camera</button>
        )}
        {camera === "unsupported" && <p className="notice small">This browser can't read QR codes. Use Chrome on Android, or type the code below.</p>}
        {camera === "denied" && <p className="notice small">The camera is blocked. Allow camera access for this site, or type the code below.</p>}

        <label>
          Or type the code
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <input
              ref={codeRef}
              id="code"
              name="code"
              className="mono"
              placeholder="NJ-7KQ4XM"
              autoCapitalize="characters"
              onInput={(e) => delete (e.target as HTMLInputElement).dataset.fromCamera}
            />
            <button type="submit" className="btn" disabled={pending}>Go</button>
          </div>
        </label>
      </form>

      {history.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }} aria-live="polite">
          {history.map((r, i) => (
            <div key={r.at + ":" + i} className={`result ${r.ok ? "ok" : "bad"}`} style={i > 0 ? { opacity: 0.75, fontWeight: 400 } : undefined}>
              {r.ok ? "✓ " : "✗ "}{r.message}
            </div>
          ))}
          <p className="small muted">
            {history.filter((r) => r.ok).length} scanned this session.
          </p>
        </div>
      )}
    </div>
  );
}
