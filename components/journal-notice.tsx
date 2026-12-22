"use client";

import { useLang } from "./language";
import type { useJournal } from "./use-journal";

export function JournalNotice({ journal }: { journal: ReturnType<typeof useJournal> }) {
  const { t } = useLang();
  if (journal.state === "loading") return <p role="status">{t.reports.loading}</p>;
  const reading = journal.state === "error";
  if (journal.conflict) return (
    <div role="alert" className="flex items-center justify-between gap-3 rounded-xl bg-danger/10 p-3 text-sm">
      {t.reports.conflict}
      <button type="button" className="font-semibold underline" onClick={() => window.location.reload()}>
        {t.reports.reload}
      </button>
    </div>
  );
  if (!reading && !journal.retry) return null;
  return (
    <div role="alert" className="flex items-center justify-between gap-3 rounded-xl bg-danger/10 p-3 text-sm">
      {reading ? t.reports.loadFailed : t.errors.saveFail}
      <button type="button" className="font-semibold underline" onClick={() => reading ? journal.reload() : journal.retry?.()}>
        {t.reports.retry}
      </button>
    </div>
  );
}
