import { useMemo, useState } from "react";
import { useLang } from "./language";
import { confirmReportOwner } from "@/actions/history";
import {
  breakdown,
  csv,
  metrics,
  previousPeriod,
  ranges,
  reportPeriod,
  score,
  series,
  variation,
  weekOf,
  type Timeline,
} from "@/lib/reports";
import { habitStart, weekdayIso, type Habit, type HabitChain, type HabitCategory } from "@/lib/types";
import { outcome, chainDay, chainStart } from "@/lib/domain/daily";
import { streakUsage } from "@/lib/streak";
import type { useJournal } from "./use-journal";

type Selection = ReturnType<typeof reportPeriod>;
const field = "rounded-xl border border-border bg-surface px-3 py-2 text-sm min-w-0";
export function PeriodPicker({
  period,
  select,
  first,
  today,
  busy,
}: {
  period: Selection;
  select: (next: Selection) => void;
  first: string;
  today: string;
  busy: boolean;
}) {
  const es = useLang().lang === "es";
  const labels = es
    ? ["7 días", "30 días", "90 días", "Mes", "Año", "Historial completo", "Personalizado"]
    : ["7 days", "30 days", "90 days", "Month", "Year", "All time", "Custom"];
  return (
    <fieldset disabled={busy} className="flex flex-wrap items-center gap-3">
      <select
        className={field}
        aria-label={es ? "Periodo" : "Period"}
        value={period.range}
        onChange={(e) => {
          const next = e.target.value;
          select(reportPeriod(next, today, first, period.start, next === "custom" ? period.end : today));
        }}
      >
        {ranges.map((r, i) => (
          <option key={r} value={r}>
            {labels[i]}
          </option>
        ))}
      </select>
      {period.range === "custom" ? (
        <form
          key={period.start + period.end}
          className="flex flex-wrap items-end gap-2 text-xs"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            select(reportPeriod("custom", today, first, String(data.get("from")), String(data.get("to"))));
          }}
        >
          <label>
            {es ? "Desde" : "From"}
            <input
              className={"block " + field}
              name="from"
              type="date"
              required
              min="1900-01-01"
              max={today}
              defaultValue={period.start}
              onChange={(e) => {
                const to = e.currentTarget.form?.elements.namedItem("to") as HTMLInputElement;
                to.min = e.target.value;
              }}
            />
          </label>
          <label>
            {es ? "Hasta" : "To"}
            <input
              className={"block " + field}
              name="to"
              type="date"
              required
              min={period.start}
              max={today}
              defaultValue={period.end}
            />
          </label>
          <button className={field}>{es ? "Aplicar" : "Apply"}</button>
        </form>
      ) : (
        <>
          {period.range === "month" && (
            <input
              className={field}
              type="month"
              aria-label={labels[3]}
              min="1900-01"
              max={today.slice(0, 7)}
              value={period.end.slice(0, 7)}
              onChange={(e) => select(reportPeriod("month", today, first, undefined, e.target.value + "-01"))}
            />
          )}
          {period.range === "year" && (
            <select
              className={field}
              aria-label={labels[4]}
              value={period.end.slice(0, 4)}
              onChange={(e) =>
                select(reportPeriod("year", today, first, undefined, e.target.value + "-01-01"))
              }
            >
              {Array.from(
                { length: Number(today.slice(0, 4)) - Number(first.slice(0, 4)) + 1 },
                (_, i) => Number(today.slice(0, 4)) - i,
              ).map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          )}
          <span className="text-sm tabular-nums text-muted">
            {period.start} – {period.end}
          </span>
        </>
      )}
    </fieldset>
  );
}

function Bars({ rows }: { rows: ReturnType<typeof breakdown> }) {
  const { t } = useLang();
  return (
    <div className="my-2 max-h-60 space-y-2 overflow-auto">
      {rows.map((r, idx) => (
        <div key={r.label + idx} className="flex items-center gap-2 text-xs tabular-nums">
          <span className="w-24 truncate" title={r.label}>
            {r.label}
          </span>
          <div className="h-2 flex-1 rounded-full bg-default">
            <div className="h-full rounded-full bg-accent" style={{ width: (r.rate ?? 0) * 100 + "%" }} />
          </div>
          <span className="w-28 text-right">
            {r.rate === null
              ? t.reports.noData
              : r.done + "/" + r.total + " · " + Math.round(r.rate * 100) + "%"}
          </span>
        </div>
      ))}
    </div>
  );
}

function Download({
  owner,
  days,
  name,
  busy,
}: {
  owner: string;
  days: Timeline;
  name: string;
  busy: boolean;
}) {
  const { lang, t } = useLang();
  const [error, fail] = useState(false);
  const [working, set] = useState(false);
  const rows = days.flatMap((d) => d.steps);
  async function save(format: string) {
    set(true);
    fail(false);
    try {
      if (!(await confirmReportOwner(owner))) throw Error();
      const text =
        format === "csv"
          ? csv(rows)
          : JSON.stringify({ name, start: days[0].date, end: days.at(-1)?.date, rows }, null, 2);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([text], { type: format === "csv" ? "text/csv;charset=utf-8" : "application/json" }),
      );
      a.download = "habits-" + days[0].date + "-" + days.at(-1)?.date + "." + format;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch {
      fail(true);
    } finally {
      set(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-xs">
      <span className="flex-1">
        {name} · {rows.length} {lang === "es" ? "filas" : "rows"}
        <br />
        {days[0]?.date} – {days.at(-1)?.date}
      </span>
      {["csv", "json"].map((f) => (
        <button
          key={f}
          disabled={working || busy || !rows.length}
          onClick={() => save(f)}
          className={field + " disabled:opacity-50"}
        >
          {f.toUpperCase()}
        </button>
      ))}
      {error && <p role="alert">{t.reports.loadFailed}</p>}
    </div>
  );
}

export function ReportInsights({
  period,
  today,
  journal,
  habit,
  chain,
  habits,
  categories,
}: {
  period: Selection;
  today: string;
  journal: ReturnType<typeof useJournal>;
  habit?: Habit;
  chain?: HabitChain;
  habits: Habit[];
  categories: HabitCategory[];
}) {
  const { lang, t } = useLang(),
    es = lang === "es";
  const logs = journal.logs;
  const [open, show] = useState(false);
  const data = useMemo(() => {
    const prev = previousPeriod(period);
    const days = series(habit, chain, logs, today, period);
    const earlier = series(habit, chain, logs, today, prev);
    const start = habit ? habitStart(habit) : (chain?.routine?.valid_from ?? chainStart(chain?.habits ?? []));
    const usage = streakUsage(
      start || today,
      period.end,
      (date) =>
        habit ? outcome(habit, logs, date, today) : chainDay(chain?.habits ?? [], logs, date, today, chain),
      (habit ? [habit] : (chain?.habits ?? [])).flatMap((h) => h.resets ?? []),
      period.start,
    );
    const groups = new Map<string, { status: Timeline[number]["status"]; date: string }[]>();
    const byStep = new Map<string, { label: string; items: Timeline }>();
    for (const day of days) {
      const seen = new Set<string>();
      for (const step of day.steps) {
        if (seen.has(step.habitId)) continue;
        seen.add(step.habitId);
        if (!byStep.has(step.habitId)) byStep.set(step.habitId, { label: step.habit, items: [] });
        byStep.get(step.habitId)!.items.push({ ...day, status: step.stepStatus });
      }
    }
    let perfect = 0;
    for (const { date } of days) {
      let n = 0,
        done = 0;
      for (const h of habits) {
        const status = outcome(h, logs, date, today);
        if (status === "rest") continue;
        n++;
        if (status === "done") done++;
        const key = h.category_id ?? "";
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push({ date, status });
      }
      if (n && done === n) perfect++;
    }
    return {
      steps: Array.from(byStep.values(), ({ label, items }) => ({ label, ...score(items) })),
      days,
      prev,
      prior: score(earlier),
      delta: variation(days, earlier),
      usage,
      perfect,
      stats: metrics(days),
      groups: Array.from(groups, ([id, items]) => ({
        label: categories.find((c) => c.id === id)?.name ?? (es ? "Sin categoría" : "Uncategorized"),
        ...score(items),
      })),
    };
  }, [period, habit, chain, logs, today, habits, categories, es]);
  const { days, prev, prior, delta, usage, perfect, stats, groups } = data;
  const weekday = (date: string) =>
    new Date(date + "T12:00:00").toLocaleDateString(lang, { weekday: "long" });
  const duration = days.flatMap((d) => d.steps).reduce((sum, s) => sum + s.elapsedMs, 0);
  const recent = days.slice(-7);
  const before = days.slice(-14, -7);
  const sample = score(recent);
  const change = before.length === 7 ? variation(recent, before) : null;
  const best = breakdown(days, weekday)
    .filter((r) => r.total)
    .sort((a, b) => b.rate! - a.rate!)[0];
  const pending = [
    ...new Set(
      recent.flatMap((d) =>
        d.steps.filter((s) => ["pending", "progress"].includes(s.stepStatus)).map((s) => s.habit),
      ),
    ),
  ];
  const labels = {
    done: t.today.done,
    missed: t.today.missed,
    progress: t.reports.progress,
    pending: t.habit.pendingToday,
    rest: t.habit.restDay,
    future: t.reports.future,
  };
  const fmt = (n: number | null) =>
    n == null ? t.reports.noData : n.toLocaleString(lang, { maximumFractionDigits: 2 });
  const details = "border-t border-border pt-3";
  return (
    <section className="space-y-3 rounded-2xl border border-border/50 bg-surface p-4 text-sm">
      <h2 className="font-semibold">{es ? "Evolución" : "Trend"}</h2>
      {delta !== null && (
        <p data-testid="comparison" className="text-xs">
          <strong>
            {delta > 0 ? "+" : ""}
            {fmt(delta)} pp
          </strong>{" "}
          · {prev.start} – {prev.end} · {prior.done}/{prior.total}
        </p>
      )}
      <Bars rows={breakdown(days, weekOf).slice(-6)} />
      <p className="text-xs text-muted">
        {es ? "Semanas desde el lunes · Rachas al" : "Weeks starting Monday · Streaks as of"} {period.end}
      </p>
      <dl className="grid grid-cols-2 gap-3 text-xs">
        {[
          [es ? "Racha media" : "Mean streak", fmt(usage.mean)],
          [es ? "Protecciones usadas" : "Freezes used", usage.used],
          [es ? "Días parciales" : "Partial days", stats.partial],
          [
            es ? "Logros tras un fallo" : "Wins after a miss",
            stats.failures ? stats.recovered + "/" + stats.failures : t.reports.noData,
          ],
          [es ? "Días perfectos · todos los hábitos" : "Perfect days · all habits", perfect],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-muted">{k}</dt>
            <dd className="text-base font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      {duration > 0 && (
        <p className="text-xs">
          {es ? "Tiempo registrado" : "Recorded time"} · {fmt(duration / 60000)} min
        </p>
      )}
      {stats.units.map((u) => (
        <p className="text-xs" key={u.unit}>
          <b>
            {fmt(u.sum)} {u.unit}
          </b>{" "}
          · {t.reports.avg} {fmt(u.avg)} · {es ? "Promedio en días logrados" : "Achieved-day average"}{" "}
          {fmt(u.achieved)}
        </p>
      ))}
      <div className="rounded-xl bg-accent/10 p-3 text-xs leading-5">
        <b>
          {recent[0]?.date} – {period.end}
        </b>{" "}
        · {sample.total ? sample.done + "/" + sample.total : t.reports.noData}
        {change !== null && (
          <>
            {" "}
            · {change > 0 ? "+" : ""}
            {fmt(change)} pp {es ? "frente a los 7 días anteriores" : "vs previous 7 days"}
          </>
        )}
        {best && (
          <p>
            {es ? "Mejor día del periodo" : "Best weekday in period"} · {best.label} ({best.done}/{best.total}
            )
          </p>
        )}
        {!!pending.length && (
          <p>
            {es ? "Pendientes" : "Pending"} · {pending.join(", ")}
          </p>
        )}
      </div>
      <details className={details}>
        <summary>{es ? "Semanas, meses y días de la semana" : "Weeks, months and weekdays"}</summary>
        <Bars rows={breakdown(days, weekOf)} />
        <Bars rows={breakdown(days, (d) => d.slice(0, 7))} />
        <Bars rows={breakdown(days, weekday)} />
      </details>
      {chain && (
        <details className={details}>
          <summary>{es ? "Cumplimiento por paso" : "Completion by step"}</summary>
          <Bars rows={data.steps} />
        </details>
      )}
      <details className={details}>
        <summary>{es ? "Categorías · todos los hábitos" : "Categories · all habits"}</summary>
        <Bars rows={groups} />
      </details>
      <details onToggle={(e) => show(e.currentTarget.open)} className={details}>
        <summary>
          {es ? "Calendario del periodo y detalle diario" : "Period calendar and daily details"}
        </summary>
        {open && (
          <>
            <div className="my-3 grid max-h-60 grid-cols-3 gap-3 overflow-auto">
              {breakdown(days, (d) => d.slice(0, 7)).map(({ label }) => (
                <div key={label} className="text-xs">
                  {label}
                  <div className="mt-1 grid grid-cols-7 gap-0.5">
                    {days
                      .filter((d) => d.date.startsWith(label))
                      .map((d, i) => (
                        <span
                          key={d.date}
                          title={d.date + " · " + labels[d.status]}
                          style={{ gridColumnStart: i ? undefined : weekdayIso(d.date) }}
                          className={
                            "aspect-square rounded-sm " +
                            (d.status === "done"
                              ? "bg-accent"
                              : d.status === "missed"
                                ? "bg-danger/50"
                                : "bg-default")
                          }
                        />
                      ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="max-h-72 overflow-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr>
                    <th>{es ? "Fecha" : "Date"}</th>
                    <th>{es ? "Resultado" : "Result"}</th>
                    <th>{es ? "Pasos y valores" : "Steps and values"}</th>
                  </tr>
                </thead>
                <tbody>
                  {days.map((d) => (
                    <tr key={d.date} className="border-t border-border">
                      <th className="whitespace-nowrap py-2 pr-2">{d.date}</th>
                      <td>{labels[d.status]}</td>
                      <td>
                        {d.steps.map((s) => (
                          <p key={s.habitId + s.counterId}>
                            {s.habit} {s.counter} · {labels[s.stepStatus]} {s.value} {s.unit}
                            {s.goalTarget && (
                              <>
                                {" "}
                                · {s.goalDone}/{s.goalTarget}
                              </>
                            )}
                            {!!s.elapsedMs && <> · {Math.round(s.elapsedMs / 1000)} s</>}
                          </p>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </details>
      <Download
        owner={habits[0].user_id}
        name={habit?.name ?? chain?.name ?? ""}
        days={days}
        busy={!!journal.pending || journal.state !== "ready"}
      />
    </section>
  );
}
