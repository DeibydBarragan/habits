import { useState } from "react";
import { CalendarClock } from "lucide-react";
import { GlassModal } from "./glass-modal";
import { useLang } from "./language";
import { suggestTime } from "@/actions/personal";
import { saveSchedule } from "@/actions/schedules";
import { goalAt, type Goal } from "@/lib/domain/plans";
import { habitStart, type Habit, type Routine } from "@/lib/types";

const field = "mt-1 block min-w-0 w-full rounded-xl border border-border bg-surface p-2.5 text-sm";
export function ScheduleEditor({
  item,
  today,
  zone,
  suggest,
}: {
  item: Habit | Routine;
  today: string;
  zone?: string;
  suggest?: boolean;
}) {
  const [open, set] = useState(false);
  const es = useLang().lang === "es";
  const label = es ? "Programar" : "Schedule";
  return (
    <>
      <button
        onClick={() => set(true)}
        className="mt-2 flex items-center gap-2 self-start rounded-lg py-1 text-xs font-medium text-accent"
        aria-label={label + " " + item.name}
      >
        <CalendarClock size={15} />
        {label}
      </button>
      {open && (
        <GlassModal isOpen onClose={() => set(false)} title={label + " · " + item.name}>
          <Editor {...{ item, today, zone, suggest }} close={() => set(false)} />
        </GlassModal>
      )}
    </>
  );
}
function Editor({
  item,
  today,
  zone,
  suggest,
  close,
}: {
  item: Habit | Routine;
  today: string;
  zone?: string;
  suggest?: boolean;
  close: () => void;
}) {
  const { lang, t } = useLang(),
    es = lang === "es";
  const habit = "user_id" in item ? item : null;
  const plan = habit?.plan;
  const current = habit ? goalAt(habit, today) : null;
  const [unit, choose] = useState<Goal["unit"]>(current?.unit ?? "day");
  const [changed, dirty] = useState(false);
  const [busy, set] = useState(false);
  const [error, fail] = useState(false);
  const [enabled, enable] = useState(!!plan?.reminder);
  const r = plan?.reminder;
  const [time, changeTime] = useState(r?.time ?? "09:00");
  const [advice, advise] = useState<Awaited<ReturnType<typeof suggestTime>> | undefined>();
  const max = unit === "week" ? 7 : 31;
  return (
    <form
      className="flex flex-col gap-4 text-sm"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const get = (key: string) => String(data.get(key) ?? "");
        const target = Number(get("target") || 1);
        set(true);
        fail(false);
        const ok = await saveSchedule({
          id: item.id,
          chain: !habit,
          from: get("from") || null,
          to: get("to") || null,
          goal: changed
            ? {
                unit,
                from: get("start"),
                target,
                increase: Number(get("increase")),
                limit: Number(get("limit") || target),
              }
            : null,
          instructions: get("guide"),
          rest: Number(get("rest")),
          reminder: enabled
            ? {
                time: get("time"),
                days: data.getAll("days").map(Number),
                zone: get("zone"),
                quietStart: get("quietStart"),
                quietEnd: get("quietEnd"),
              }
            : null,
        }).catch(() => false);
        set(false);
        if (ok) close();
        else fail(true);
      }}
    >
      {habit && (
        <fieldset className="grid grid-cols-2 gap-3" onChange={() => dirty(true)}>
          <label>
            {es ? "Frecuencia" : "Frequency"}
            <select className={field} value={unit} onChange={(e) => choose(e.target.value as Goal["unit"])}>
              <option value="day">{es ? "Diaria" : "Daily"}</option>
              <option value="week">{es ? "Semanal" : "Weekly"}</option>
              <option value="month">{es ? "Mensual" : "Monthly"}</option>
            </select>
          </label>
          <label>
            {es ? "Desde" : "From"}
            <input
              className={field}
              type="date"
              name="start"
              required
              min={habitStart(habit)}
              defaultValue={today > habitStart(habit) ? today : habitStart(habit)}
            />
          </label>
          {unit !== "day" && (
            <>
              <label>
                {es ? "Días logrados" : "Days met"}
                <input
                  className={field}
                  type="number"
                  name="target"
                  required
                  min={1}
                  max={max}
                  defaultValue={current?.target ?? 3}
                />
              </label>
              <label>
                {es ? "Sumar por periodo" : "Add each period"}
                <input
                  className={field}
                  type="number"
                  name="increase"
                  min={0}
                  max={30}
                  defaultValue={current?.increase ?? 0}
                />
              </label>
              <label>
                {es ? "Máximo" : "Cap"}
                <input
                  className={field}
                  type="number"
                  name="limit"
                  min={1}
                  max={max}
                  defaultValue={current?.limit ?? max}
                />
              </label>
              <p className="self-end text-xs text-muted">
                {es
                  ? "Cada día cuenta una vez. Solo se evalúan periodos cerrados."
                  : "Each day counts once. Only closed periods are evaluated."}
              </p>
            </>
          )}
          {plan?.goals.map((g) => (
            <small className="col-span-2 text-muted" key={g.from}>
              {g.from} · {g.target} / {es ? { week: "semana", month: "mes", day: "día" }[g.unit] : g.unit}{" "}
              {g.increase > 0 && "(+" + g.increase + " → " + g.limit + ")"}
            </small>
          ))}
        </fieldset>
      )}
      <fieldset className="grid grid-cols-2 gap-2 border-t border-border pt-3">
        <legend className="font-semibold">{es ? "Pausa inclusiva" : "Pause (inclusive)"}</legend>
        <label>
          {es ? "Inicio" : "Start"}
          <input className={field} type="date" name="from" required={!habit} />
        </label>
        <label>
          {es ? "Fin" : "End"}
          <input className={field} type="date" name="to" required={!habit} />
        </label>
        {item.pauses?.map((p) => (
          <small className="col-span-2 text-muted" key={p.starts_on}>
            {p.starts_on} – {p.ends_on}
          </small>
        ))}
        {!habit && (
          <small className="col-span-2">
            {es
              ? "Se pausa la rutina. Los hábitos compartidos siguen disponibles."
              : "Pauses this routine. Shared habits remain available."}
          </small>
        )}
      </fieldset>
      {habit && (
        <>
          <label>
            {es ? "Instrucciones del paso" : "Step instructions"}
            <textarea className={field} name="guide" maxLength={500} defaultValue={plan?.instructions} />
          </label>
          <label>
            {es ? "Descanso después del paso (s)" : "Rest after step (s)"}
            <input
              className={field}
              name="rest"
              type="number"
              min={0}
              max={3600}
              defaultValue={plan?.rest_seconds ?? 0}
            />
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={enabled} onChange={(e) => enable(e.target.checked)} />
            {es ? "Recordarme en Hoy" : "Remind me in Today"}
          </label>
          {enabled && (
            <fieldset className="grid grid-cols-2 gap-2">
              <label>
                {es ? "Hora" : "Time"}
                <input
                  className={field}
                  name="time"
                  type="time"
                  required
                  value={time}
                  onChange={(e) => changeTime(e.target.value)}
                />
              </label>
              <label>
                {es ? "Zona horaria" : "Time zone"}
                <input
                  className={field}
                  name="zone"
                  required
                  list={"zones-" + item.id}
                  defaultValue={r?.zone ?? zone ?? "UTC"}
                />
              </label>
              {suggest && r && habit && (
                <div className="col-span-2 rounded-xl bg-accent/10 p-3">
                  <button
                    type="button"
                    className="font-semibold text-accent"
                    onClick={async () => {
                      set(true);
                      try {
                        advise(await suggestTime(habit.user_id, habit.id));
                      } catch {
                        fail(true);
                      } finally {
                        set(false);
                      }
                    }}
                  >
                    {es ? "Consultar horario sugerido" : "Check suggested time"}
                  </button>
                  {advice === null && (
                    <p>
                      {es
                        ? "Sin sugerencia. Se necesitan al menos 7 días registrados en 4 semanas y un patrón claro en tu zona."
                        : "No suggestion. At least 7 logged days in 4 weeks and a clear pattern in your time zone are needed."}
                    </p>
                  )}
                  {advice && (
                    <>
                      <p>
                        {es ? "Últimas 4 semanas" : "Last 4 weeks"} · {advice.count}/{advice.total}{" "}
                        {es ? "registros en la hora de las" : "entries in the hour starting at"} {advice.time}{" "}
                        ({r.zone}).
                      </p>
                      <button
                        type="button"
                        disabled={time === advice.time}
                        className="mt-2 font-semibold underline"
                        onClick={() => changeTime(advice.time)}
                      >
                        {es ? "Usar esta hora al guardar" : "Use this time when saving"}
                      </button>
                    </>
                  )}
                </div>
              )}
              <datalist id={"zones-" + item.id}>
                {Intl.supportedValuesOf?.("timeZone").map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </datalist>
              <div className="col-span-2 flex justify-between">
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <label className="grid gap-1 text-center text-xs" key={d}>
                    {new Date(2024, 0, d).toLocaleDateString(lang, { weekday: "short" })}
                    <input
                      type="checkbox"
                      name="days"
                      value={d}
                      defaultChecked={(r?.days ?? habit.days_active).includes(d)}
                    />
                  </label>
                ))}
              </div>
              <label>
                {es ? "Silencio desde" : "Quiet from"}
                <input
                  className={field}
                  name="quietStart"
                  type="time"
                  required
                  defaultValue={r?.quietStart ?? "22:00"}
                />
              </label>
              <label>
                {es ? "Hasta" : "Until"}
                <input
                  className={field}
                  name="quietEnd"
                  type="time"
                  required
                  defaultValue={r?.quietEnd ?? "07:00"}
                />
              </label>
            </fieldset>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-danger">
          {t.errors.saveFail}{" "}
          {es ? "Revisa fechas, días, zona y máximo." : "Check dates, days, zone and cap."}
        </p>
      )}
      <button
        disabled={busy}
        className="self-end rounded-full bg-accent px-4 py-2 font-semibold text-accent-foreground"
      >
        {es ? "Guardar programación" : "Save schedule"}
      </button>
    </form>
  );
}
