"use client";

import { useEffect } from "react";

export function ServiceWorker({ clearPages = false }: { clearPages?: boolean }) {
  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker.register("/sw.js").then((reg) => {
      if (clearPages) (reg.active ?? navigator.serviceWorker.controller)?.postMessage("clear-pages");
    }).catch(() => undefined);
  }, [clearPages]);
  return null;
}
