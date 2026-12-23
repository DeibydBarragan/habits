import { useEffect, useState, useSyncExternalStore } from "react";
import { finishSession } from "@/actions/schedules";
import { elapsed, stopTimer, type Timer } from "@/lib/domain/plans";
import { toLocalISODate, type Habit } from "@/lib/types";
import { useLang } from "./language";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("habits-clock", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("habits-clock", callback);
  };
}
function read(key: string) {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}
function clock(ms: number) {
  const s = Math.floor(ms / 1000);
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map((v) => String(v).padStart(2, "0"))
    .join(":");
}
export function BreakClock({ until, skip }: { until: number; skip: () => void }) {
  const es = useLang().lang === "es";
  const [now, tick] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  if (now >= until) return null;
  return (
    <div className="flex w-full items-center justify-between rounded-xl bg-surface p-3 text-sm" role="status">
      {es ? "Descanso" : "Rest"} · {clock(until - now)}{" "}
      <button onClick={skip}>{es ? "Omitir descanso" : "Skip rest"}</button>
    </div>
  );
}
export function GuidedClock({ habits, current, zone }: { habits: Habit[]; current?: Habit; zone?: string }) {
  const { t, lang } = useLang(),
    es = lang === "es";
  const key = "habits:timer:" + habits[0]?.user_id;
  const raw = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => "",
  );
  let timer: Timer | null = null;
  try {
    timer = raw ? JSON.parse(raw) : null;
  } catch {}
  const habit = timer ? habits.find((h) => h.id === timer?.habitId) : current;
  const [now, tick] = useState(0);
  const [busy, set] = useState(false);
  const [error, fail] = useState(false);
  const [choosing, choose] = useState(false);
  const running = timer?.running;
  useEffect(() => {
    if (running == null) return;
    const id = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(id);
  }, [running]);
  if (!habit && timer)
    return (
      <button className="text-sm underline" onClick={() => write(null, now)}>
        {es ? "Descartar temporizador de un hábito archivado" : "Discard archived habit timer"}
      </button>
    );
  if (!habit) return null;
  function write(next: Timer | null, stamp: number) {
    try {
      if (read(key) !== raw) {
        window.dispatchEvent(new Event("habits-clock"));
        return false;
      }
      if (next) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
      window.dispatchEvent(new Event("habits-clock"));
      tick(stamp);
      fail(false);
      return true;
    } catch {
      fail(true);
      return false;
    }
  }
  const today = () => toLocalISODate(new Date(), zone);
  async function finish(stamp: number, day?: string) {
    if (!timer) return;
    const stopped = stopTimer(timer, stamp);
    if (!write(stopped, stamp)) return;
    if (!day && stopped.day !== today()) {
      choose(true);
      return;
    }
    set(true);
    const ok = await finishSession(stopped.id, stopped.habitId, day ?? stopped.day, stopped.ms).catch(
      () => false,
    );
    if (ok) {
      if (read(key) === JSON.stringify(stopped)) {
        localStorage.removeItem(key);
        window.dispatchEvent(new Event("habits-clock"));
      }
      choose(false);
    }
    set(false);
    fail(!ok);
  }
  return (
    <fieldset disabled={busy} className="w-full rounded-xl border border-border bg-surface p-3 text-sm">
      {current?.plan?.instructions && (
        <p className="mb-2 whitespace-pre-line break-words">{current.plan.instructions}</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {timer ? (
          <>
            <strong>{habit.name}</strong>
            <output className="tabular-nums">{clock(elapsed(timer, now))}</output>
            {choosing ? (
              <>
                <span>
                  {es ? "¿A qué fecha asignar la duración?" : "Which day should receive this time?"}
                </span>
                {[...new Set([timer.day, today()])].map((d) => (
                  <button key={d} onClick={() => finish(Date.now(), d)}>
                    {d}
                  </button>
                ))}
              </>
            ) : (
              <>
                <button
                  onClick={() =>
                    write(
                      timer!.running == null
                        ? { ...timer!, running: Date.now() }
                        : stopTimer(timer!, Date.now()),
                      Date.now(),
                    )
                  }
                >
                  {timer.running == null ? (es ? "Reanudar" : "Resume") : es ? "Pausar" : "Pause"}
                </button>
                <button className="font-medium text-accent" onClick={() => finish(Date.now())}>
                  {es ? "Guardar duración" : "Save duration"}
                </button>
              </>
            )}
            <button
              onClick={() => {
                write(null, Date.now());
                choose(false);
              }}
            >
              {es ? "Descartar" : "Discard"}
            </button>
          </>
        ) : (
          <button
            className="font-medium text-accent"
            onClick={() =>
              write(
                { id: crypto.randomUUID(), habitId: habit.id, day: today(), ms: 0, running: Date.now() },
                Date.now(),
              )
            }
          >
            {es ? "Iniciar temporizador" : "Start timer"}
          </button>
        )}
      </div>
      {error && <p role="alert">{t.errors.saveFail}</p>}
    </fieldset>
  );
}
