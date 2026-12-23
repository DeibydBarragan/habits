"use client";

import { usePathname } from "next/navigation";
import { activate } from "@/lib/offline";
import { useEffect } from "react";

export function ServiceWorkerRegister() {
  const path = usePathname();
  useEffect(() => {
    if ((path === "/login" || path === "/registro") && "indexedDB" in window)
      void activate("").catch(() => {});
  }, [path]);
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
      const refresh = () => {
        if (document.visibilityState === "visible")
          void navigator.serviceWorker
            .getRegistration()
            .then((reg) => reg?.update())
            .catch(() => {});
      };
      document.addEventListener("visibilitychange", refresh);
      return () => document.removeEventListener("visibilitychange", refresh);
    }
  }, []);
  return null;
}
