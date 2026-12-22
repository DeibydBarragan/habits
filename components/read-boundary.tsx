"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { dictionaries, type Lang } from "@/lib/i18n/dictionaries";

// Each route keys this boundary by account. Never persist private records to storage.
export function ReadBoundary({ children, lang }: { children?: ReactNode; lang: Lang }) {
  const [previous, setPrevious] = useState(children);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const { reports } = dictionaries[lang];
  if (children && previous !== children) setPrevious(children);
  return (
    <>
      {!children && (
        <div role="alert" className="mx-auto flex max-w-xl items-center justify-between gap-4 p-4">
          <p>{reports.loadFailed}</p>
          <button type="button" disabled={pending} onClick={() => startTransition(() => router.refresh())}
            className="rounded-xl bg-accent px-4 py-2 text-accent-foreground">
            {pending ? reports.loading : reports.retry}
          </button>
        </div>
      )}
      <div inert={!children}>{children ?? previous}</div>
    </>
  );
}
