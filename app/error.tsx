"use client";

import { dictionaries, LANG_COOKIE } from "@/lib/i18n/dictionaries";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const english = typeof document !== "undefined" && document.cookie.split("; ").includes(LANG_COOKIE + "=en");
  const t = dictionaries[english ? "en" : "es"].reports;
  return <main className="mx-auto max-w-md p-8">
    <p role="alert">{t.loadFailed}</p>
    <button className="mt-4 rounded-xl bg-accent px-4 py-2 text-accent-foreground" onClick={reset}>{t.retry}</button>
  </main>;
}
