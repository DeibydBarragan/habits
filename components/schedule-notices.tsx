import { registerDevice, deferDevice } from "@/actions/schedules";
import { useEffect, useState } from "react";
import { useLang } from "./language";
import { progress, reminderDue } from "@/lib/domain/plans";
import { isHabitActiveOn, type Habit } from "@/lib/types";
import type { Logs } from "@/lib/domain/daily";

export function ScheduleNotices({
  habits,
  logs,
  today,
  date,
}: {
  habits: Habit[];
  logs: Logs;
  today: string;
  date: string;
}) {
  const es = useLang().lang === "es";
  return (
    <>
      {habits
        .filter((h) => h.plan)
        .map((h) => {
          const rows = logs.get(h.id);
          const goal = progress(h, rows, date, today);
          const completed = rows?.get(date)?.status === "done" || !!(goal && goal.done >= goal.target);
          return (
            <div key={h.id} className="empty:hidden space-y-2 text-sm">
              {goal && goal.status !== "rest" && (
                <div className="rounded-xl border border-border bg-surface p-3">
                  <div className="flex flex-wrap justify-between gap-1">
                    <b>{h.name}</b>
                    <span>
                      {goal.done}/{goal.target} ·{" "}
                      {goal.unit === "week" ? (es ? "Semana" : "Week") : es ? "Mes" : "Month"} · {goal.end} ·{" "}
                      {goal.status === "pending"
                        ? es
                          ? "Pendiente"
                          : "Pending"
                        : goal.status === "done"
                          ? es
                            ? "Lograda"
                            : "Met"
                          : es
                            ? "Sin lograr"
                            : "Missed"}
                    </span>
                  </div>
                  <progress aria-label={h.name} className="mt-2 h-2 w-full accent-accent" max={goal.target} value={goal.done} />
                  {goal.impossible && (
                    <a className="block text-xs underline" href="/habitos">
                      {es ? "No quedan días suficientes. Ajustar meta" : "Not enough days left. Adjust goal"}
                    </a>
                  )}
                </div>
              )}
              {today === date && h.plan?.reminder && isHabitActiveOn(h, today) && (
                <Reminder habit={h} today={today} completed={completed} />
              )}
            </div>
          );
        })}
    </>
  );
}
function Reminder({ habit, today, completed }: { habit: Habit; today: string; completed: boolean }) {
  const { lang } = useLang(),
    es = lang === "es";
  const r = habit.plan!.reminder!;
  const key = ["habits:alarm", habit.user_id, habit.id, today, r.zone, r.time].join(":");
  const device = "habits:notify:" + habit.user_id;
  const [due, setDue] = useState(false);
  const [connected, connect] = useState(false);
  const [internal, fallback] = useState(false);
  useEffect(() => {
    const check = () => {
      try {
        const until = Number(localStorage.getItem(key));
        const active = reminderDue(r, new Date(), until, completed);
        setDue(active);
        const saved = localStorage.getItem(device);
        connect(!!saved);
        if (saved && saved !== "yes") return;
        const tag = key + ":" + until;
        if (!active || localStorage.getItem(device) !== "yes" || localStorage.getItem(key + ":sent") === tag)
          return;
        if (
          !("Notification" in window) ||
          Notification.permission !== "granted" ||
          !("serviceWorker" in navigator)
        )
          return;
        localStorage.setItem(key + ":sent", tag);
        navigator.serviceWorker
          .getRegistration()
          .then((reg) =>
            reg?.showNotification("Habits", {
              body: habit.name,
              tag: key,
              renotify: false,
            } as NotificationOptions),
          )
          .catch(() => fallback(true));
      } catch {
        setDue(reminderDue(r, new Date(), 0, completed));
      }
    };
    check();
    const timer = setInterval(check, 15000);
    window.addEventListener("storage", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [key, r, device, completed, habit.name]);
  if (completed || !due) return null;
  async function disable() {
    const id = localStorage.getItem(device);
    if (id && id !== "yes") {
      if (!(await registerDevice(id, null).catch(() => false))) {
        fallback(true);
        return;
      }
      await navigator.serviceWorker
        .getRegistration()
        .then(async (reg) => (await reg?.pushManager.getSubscription())?.unsubscribe())
        .catch(() => false);
    }
    localStorage.removeItem(device);
    connect(false);
  }
  async function defer(ms: number) {
    try {
      const id = localStorage.getItem(device);
      if (id && id !== "yes" && !(await deferDevice(id, habit.id, ms === 86400000))) throw Error();
      localStorage.setItem(key, String(Date.now() + ms));
    } catch {
      fallback(true);
      return;
    }
    setDue(false);
  }
  async function allow() {
    try {
      if (
        !("Notification" in window) ||
        !("serviceWorker" in navigator) ||
        (await Notification.requestPermission()) !== "granted"
      )
        throw Error();
      const key = process.env.NEXT_PUBLIC_VAPID_KEY;
      if (key && "PushManager" in window) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (!reg?.active) throw Error();
        const sub =
          (await reg.pushManager.getSubscription()) ??
          (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
        const id = crypto.randomUUID();
        if (!(await registerDevice(id, sub.toJSON()))) {
          await sub.unsubscribe();
          throw Error();
        }
        localStorage.setItem(device, id);
      } else localStorage.setItem(device, "yes");
      connect(true);
      fallback(false);
    } catch {
      fallback(true);
    }
  }
  return (
    <aside className="flex flex-wrap items-center gap-3 rounded-xl bg-accent/10 p-3 text-xs">
      <strong>
        {r.time} · {habit.name}
      </strong>
      <button onClick={() => defer(600000)}>{es ? "Posponer 10 min" : "Snooze 10 min"}</button>
      <button onClick={() => defer(86400000)}>{es ? "Descartar hoy" : "Dismiss today"}</button>
      {connected ? (
        <button onClick={disable}>{es ? "Desactivar en este dispositivo" : "Disable on this device"}</button>
      ) : internal ? (
        <span>{es ? "Solo avisos internos" : "In-app reminders only"}</span>
      ) : (
        <button onClick={allow}>{es ? "Activar en este dispositivo" : "Enable on this device"}</button>
      )}
    </aside>
  );
}
