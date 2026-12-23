import { progress } from "./domain/plans";
import {
  habitAt,
  habitStart,
  isISODate,
  monthBounds,
  shiftDate,
  weekdayIso,
  type Habit,
  type HabitChain,
} from "./types";
import { chainDay, habitDay, outcome, membersAt, type Day, type Logs } from "./domain/daily";

export type Period = { start: string; end: string };
export const ranges = ["7", "30", "90", "month", "year", "all", "custom"];
export function reportPeriod(range: string, today: string, first: string, from?: string, to?: string) {
  const end = isISODate(to) && to >= "1900-01-01" && to <= today ? to : today;
  if (range === "custom" && isISODate(from) && from <= end && from >= "1900-01-01")
    return { range, start: from, end };
  if (range === "month") {
    const bounds = monthBounds(end.slice(0, 7));
    return { range, start: bounds.start, end: bounds.end > today ? today : bounds.end };
  }
  if (range === "year")
    return {
      range,
      start: end.slice(0, 4) + "-01-01",
      end: end.slice(0, 4) === today.slice(0, 4) ? today : end.slice(0, 4) + "-12-31",
    };
  if (range === "all") return { range, start: first, end: today };
  const days = ["7", "30", "90"].includes(range) ? range : "30";
  return { range: days, start: shiftDate(today, 1 - Number(days)), end: today };
}

export function previousPeriod({ start, end }: Period) {
  const length = (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
  return { start: shiftDate(start, -length), end: shiftDate(start, -1) };
}

type Sample = { date: string; status: Day };
export function score(days: Sample[]) {
  const done = days.filter((d) => d.status === "done").length;
  const total = done + days.filter((d) => d.status === "missed").length;
  return { done, total, rate: total ? done / total : null };
}

export function variation(current: Sample[], previous: Sample[]) {
  const a = score(current),
    b = score(previous);
  return a.rate == null || b.rate == null ? null : Math.round((a.rate - b.rate) * 1000) / 10;
}

export function series(
  h: Habit | undefined,
  chain: HabitChain | undefined,
  logs: Logs,
  today: string,
  period: Period,
) {
  const days = [];
  for (let date = period.start; date <= period.end; date = shiftDate(date, 1)) {
    const members =
      chain?.routine && chain.members
        ? membersAt(chain.routine, chain.members, date)
        : (chain?.habits ?? (h ? [h] : []));
    const status = chain
      ? chainDay(members, logs, date, today, chain)
      : h
        ? outcome(h, logs, date, today)
        : "rest";
    const steps = members.flatMap((member) => {
      const row = logs.get(member.id)?.get(date);
      const state = habitDay(member, date, today, row);
      const goal = progress(member, logs.get(member.id), date, today);
      const duration =
        member.sessions?.filter((s) => s.day === date).reduce((n, s) => n + s.elapsed_ms, 0) ?? 0;
      if (
        (state === "rest" || status === "rest") &&
        !duration &&
        !(goal && goal.end === date && status !== "rest")
      )
        return [];
      const version = member.versions?.find((v) => v.valid_from <= date);
      const dated = habitAt(member, date);
      const counters = dated.counters?.length
        ? dated.counters
        : [{ id: "", name: "", unit: dated.unit, target_count: dated.target_count }];
      return counters.map((c) => ({
        date,
        day: status,
        habitId: member.id,
        habit: member.name,
        category: member.category_id,
        version: version?.valid_from ?? habitStart(member),
        estimated: version?.estimated ?? true,
        type: dated.type,
        mode: dated.tracking_mode,
        stepStatus: state,
        recorded: !!row,
        partial: !!row?.partial,
        counterId: c.id,
        counter: c.name,
        unit: c.unit ?? "",
        target: c.target_count,
        value: c.id ? (row?.counts?.[c.id] ?? null) : (row?.count ?? null),
        goalFrom: goal?.start ?? null,
        goalUnit: goal?.unit ?? "day",
        goalTarget: goal?.target ?? null,
        goalDone: goal?.done ?? null,
        goalEnd: goal?.end ?? null,
        elapsedMs: c === counters[0] ? duration : 0,
        routineId: chain?.id ?? null,
        routine: chain?.name ?? null,
        position: chain ? members.indexOf(member) + 1 : null,
      }));
    });
    days.push({ date, status, steps });
  }
  return days;
}

export type Timeline = ReturnType<typeof series>;
export function breakdown(days: Sample[], key: (date: string) => string) {
  const groups = new Map<string, Sample[]>();
  for (const d of days) {
    const k = key(d.date);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(d);
  }
  return Array.from(groups, ([label, items]) => ({ label, ...score(items) }));
}
export const weekOf = (d: string) => shiftDate(d, 1 - weekdayIso(d));

export function metrics(days: Timeline) {
  const units = new Map<string, Map<string, { value: number; done: boolean }>>();
  let failures = 0,
    recovered = 0,
    lastMiss = false,
    partial = 0;
  for (const day of days) {
    if (day.status === "done" || day.status === "missed") {
      if (lastMiss) {
        failures++;
        if (day.status === "done") recovered++;
      }
      lastMiss = day.status === "missed";
    }
    if (day.steps.some((s) => s.partial)) partial++;
    for (const step of day.steps) {
      if (step.value == null) continue;
      const key = step.unit || step.counter || step.habit;
      if (!units.has(key)) units.set(key, new Map());
      const group = units.get(key)!;
      const old = group.get(day.date);
      group.set(day.date, { value: (old?.value ?? 0) + step.value, done: day.status === "done" });
    }
  }
  return {
    partial,
    failures,
    recovered,
    units: Array.from(units, ([unit, values]) => {
      const all = [...values.values()],
        done = all.filter((d) => d.done);
      const sum = (items: typeof all) => items.reduce((n, d) => n + d.value, 0);
      return {
        unit,
        sum: sum(all),
        avg: sum(all) / all.length,
        achieved: done.length ? sum(done) / done.length : null,
      };
    }),
  };
}

export function csv(rows: Timeline[number]["steps"]) {
  if (!rows.length) return "";
  const quote = (v: unknown) => {
    const raw = String(v ?? "");
    const safe = typeof v === "string" && /^[\s]*[=+@-]/.test(raw) ? "'" + raw : raw;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return [Object.keys(rows[0]), ...rows.map((r) => Object.values(r))]
    .map((row) => row.map(quote).join(","))
    .join("\r\n");
}
