import { useEffect, useState } from "react";
import { openAgenda, active, account, channel, saveAgenda } from "@/lib/offline";
import type { Habit } from "@/lib/types";
import type { Logs } from "@/lib/domain/daily";

export function OfflineStatus({
  saving,
  habits,
  logs,
  owner,
  today,
  lang,
}: {
  saving: boolean;
  habits: Habit[];
  logs: Logs;
  owner?: string;
  today: string;
  lang: string;
}) {
  const [label, set] = useState("");
  useEffect(() => {
    if (!owner || !("indexedDB" in window)) return;
    let stopped = false;
    const es = lang === "es";
    async function refresh(save = false) {
      if (!owner || stopped || (await active()) !== owner) return;
      const state =
        save && navigator.onLine
          ? await saveAgenda({
              owner,
              date: today,
              updated: Date.now(),
              lang,
              habits: habits.map((h) => ({
                ...h,
                plan: undefined,
                sessions: undefined,
                versions: h.versions?.slice(0, 1),
              })),
              rows: Object.fromEntries(habits.map((h) => [h.id, logs.get(h.id)?.get(today) ?? null])),
            })
          : await account(owner);
      if (stopped) return;
      const attention = state.expired || state.queue[0]?.problem;
      set(
        attention
          ? es
            ? "Requiere atención"
            : "Needs attention"
          : state.queue.length
            ? es
              ? "Guardado en este dispositivo"
              : "Saved on this device"
            : state.agenda
              ? es
                ? "Sincronizado"
                : "Synced"
              : "",
      );
    }
    const update = () => void refresh().catch(() => {});
    const watch = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(channel) : null;
    if (watch) watch.onmessage = update;
    window.addEventListener(channel, update);
    const save = () => void refresh(true).catch(() => {});
    const timer = setTimeout(save, 100);
    const offline = () => {
      void account(owner)
        .then((s) => {
          if (s.agenda && !stopped && !saving) openAgenda();
        })
        .catch(() => {});
    };
    window.addEventListener("offline", offline);
    return () => {
      stopped = true;
      clearTimeout(timer);
      watch?.close();
      window.removeEventListener(channel, update);
      window.removeEventListener("offline", offline);
    };
  }, [saving, habits, logs, owner, today, lang]);
  return label ? (
    <a className="self-end rounded-full bg-accent/10 px-3 py-2 text-xs" href="/offline.html">
      {label} · {lang === "es" ? "Agenda sin conexión" : "Offline agenda"}
    </a>
  ) : null;
}
