"use client";

import { useEffect } from "react";

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      process.env.NODE_ENV !== "production"
    ) {
      return;
    }

    const basePath = process.env.NEXT_PUBLIC_BASE_PATH?.trim() || "";
    void navigator.serviceWorker.register(`${basePath}/sw.js`).catch(() => {
      // Ignore registration errors on unsupported contexts
    });
  }, []);

  return null;
}
