// Offline benchmark only. No profile, note, identifier or reminder delivery is needed.
import { suggestedHour } from "../lib/personal";
import { shiftDate, weekdayIso, type Habit } from "../lib/types";
import type { Reminder } from "../lib/domain/plans";

export type Day = { date: string; hour: number | null };
export const methods = ["Configurado", "Fase 9", "Día semanal", "Ponderado"] as const;
export type Method = (typeof methods)[number];
const days = [1, 2, 3, 4, 5, 6, 7];
const reminder: Reminder = {
  zone: "UTC",
  days,
  time: "09:00",
  quietStart: "22:00",
  quietEnd: "07:00",
};
const sample: Habit = {
  id: "",
  user_id: "",
  name: "",
  type: "build",
  days_active: days,
  category_id: null,
  color: "#000000",
  archived: false,
  tracking_mode: "check",
  unit: null,
  target_count: null,
  next_habit_id: null,
  created_at: "2025-01-01T00:00:00Z",
  starts_on: "2025-01-01",
};
const configured = Number(reminder.time.slice(0, 2));
const clock = (hour: number) => String(hour).padStart(2, "0") + ":00";

// The configured hour remains in effect when a rule abstains.
export function predict(series: Day[], date: string): Record<Method, number> {
  const lower = shiftDate(date, -28);
  const history = series
    .filter((d): d is { date: string; hour: number } => d.date >= lower && d.date < date && d.hour !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
  const out = {
    Configurado: configured,
    "Fase 9": configured,
    "Día semanal": configured,
    Ponderado: configured,
  };
  if (history.length < 7) return out;
  const base = suggestedHour(
    sample,
    reminder,
    history.map((d) => ({
      date: d.date,
      updated_at: d.date + "T" + clock(d.hour) + ":00Z",
    })),
  );
  if (base) out["Fase 9"] = Number(base.time.slice(0, 2));
  const weekday = weekdayIso(date);
  const same = history.filter((d) => weekdayIso(d.date) === weekday);
  const recent = shiftDate(date, -7);
  function mode(pool: typeof history, weighted: boolean) {
    const votes = new Map<number, number>();
    let total = 0;
    for (const d of pool) {
      const weight = weighted ? (d.date >= recent ? 3 : 1) * (weekdayIso(d.date) === weekday ? 4 : 1) : 1;
      votes.set(d.hour, (votes.get(d.hour) ?? 0) + weight);
      total += weight;
    }
    const top = [...votes].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    if (
      !top ||
      top[1] < 0.6 * total ||
      clock(top[0]) < reminder.quietEnd ||
      clock(top[0]) >= reminder.quietStart
    )
      return configured;
    return top[0];
  }
  if (same.length >= 2) out["Día semanal"] = mode(same, false);
  out.Ponderado = mode(history, true);
  return out;
}

export const scenarios = ["Estable", "Semanal", "Cambio", "Irregular", "Escaso"] as const;
type Scenario = (typeof scenarios)[number];
export function synthetic(scenario: Scenario): Day[] {
  let seed = 1249;
  return Array.from({ length: 84 }, (_, i) => {
    const date = shiftDate("2026-01-05", i);
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const hours = {
      Estable: 8,
      Semanal: weekdayIso(date) <= 5 ? 8 : 17,
      Cambio: i < 42 ? 8 : 18,
      Irregular: [8, 9, 14, 19][seed >>> 30],
      Escaso: 8,
    };
    const missing = scenario === "Escaso" ? i % 7 !== 0 : i % 9 === 4;
    return { date, hour: missing ? null : hours[scenario] };
  });
}

type Counts = {
  days: number;
  observed: number;
  hits: number;
  offers: number;
  switches: number;
  pairs: number;
  offerHits: number;
  observedOffers: number;
};
export function evaluate(series: Day[], start: number, end: number) {
  const scores = new Map<Method, Counts>();
  for (const m of methods)
    scores.set(m, {
      days: 0,
      observed: 0,
      hits: 0,
      offers: 0,
      switches: 0,
      pairs: 0,
      offerHits: 0,
      observedOffers: 0,
    });
  let previous: Record<Method, number> | undefined;
  for (const day of series.slice(start, end)) {
    const next = predict(series, day.date);
    for (const m of methods) {
      const s = scores.get(m)!;
      s.days++;
      if (next[m] !== configured) s.offers++;
      if (day.hour !== null) {
        s.observed++;
        if (next[m] !== configured) {
          s.observedOffers++;
          if (next[m] === day.hour) s.offerHits++;
        }
        if (next[m] === day.hour) s.hits++;
      }
      if (previous) {
        s.pairs++;
        if (previous[m] !== next[m]) s.switches++;
      }
    }
    previous = next;
  }
  return scores;
}

// Only for a future opt-in pilot. Unknown outcomes stay out of denominators.
type Exposure = { accepted: boolean | null; completedNext: boolean | null; dismissed: boolean | null };
export function pilotMetrics(rows: Exposure[]) {
  const rate = (values: (boolean | null)[]) => {
    const observed = values.filter((v) => v !== null);
    return observed.length ? observed.filter(Boolean).length / observed.length : null;
  };
  return {
    acceptance: rate(rows.map((r) => r.accepted)),
    subsequentCompletion: rate(rows.filter((r) => r.accepted === true).map((r) => r.completedNext)),
    dismissal: rate(rows.map((r) => r.dismissed)),
  };
}

export function report() {
  const lines = [
    "| Patrón | Antigüedad | Días con registro | Configurado | Fase 9 | Día semanal | Ponderado |",
    "|---|---|---:|---:|---:|---:|---:|",
  ];
  for (const scenario of scenarios) {
    const series = synthetic(scenario);
    for (const [start, end] of [
      [0, 28],
      [28, 84],
    ]) {
      const scores = evaluate(series, start, end);
      const n = scores.get("Configurado")!;
      const cells = methods.map((m) => {
        const s = scores.get(m)!;
        const precision = s.observedOffers ? `${s.offerHits}/${s.observedOffers}` : "—";
        return [s.hits, precision, s.offers, s.switches].join(" · ");
      });
      lines.push(["", scenario, start === 0 ? "1–28" : "29–84", n.observed, ...cells, ""].join(" | ").trim());
    }
  }
  return lines.join("\n");
}
