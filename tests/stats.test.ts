import { describe, expect, it } from "vitest";
import { buildHabitChains, computeChainStats } from "@/lib/chains";
import { chainDay } from "@/lib/domain/daily";
import { applyCommand } from "@/lib/domain/logs";
import { computeHabitStreak, habitStreak } from "@/lib/streak";
import { habitAt, isHabitActiveOn, shiftDate, weekdayIso } from "@/lib/types";
import { a, b, daily, group, habit, log, today } from "./fixtures";

describe("estadísticas de cadenas", () => {
  it("R01 · una cadena creada hoy empieza en 1/1", () => {
    const created_at = today + "T12:00:00Z";
    const [chain] = buildHabitChains([habit(a, { next_habit_id: b, created_at }), habit(b, { created_at })]);
    expect(computeChainStats(chain, group([log(a), log(b)]), today))
      .toMatchObject({ rate30d: 100, activeDays: 1, completedDays: 1 });
  });

  it("R02 · hoy pendiente no penaliza los 29 días anteriores", () => {
    const [chain] = buildHabitChains([habit(a, { next_habit_id: b }), habit(b)]);
    const rows = [a, b].flatMap(id => Array.from({length: 29}, (_, i) => log(id, shiftDate(today, -i-1))));
    expect(computeChainStats(chain, group(rows), today)).toMatchObject({
      rate30d: 100, activeDays: 29, completedDays: 29, streak: { current: 29, todayPending: true },
    });
  });

  it("R03 · una cadena lunes/martes tiene diez jornadas, sin penalizar los descansos", () => {
    const [chain] = buildHabitChains([habit(a, { next_habit_id: b, days_active: [1] }), habit(b, {days_active: [2]})]);
    const dates = Array.from({length: 30}, (_, i) => shiftDate(today, -i)).filter(d => weekdayIso(d) < 3);
    const rows = dates.map(d => log(weekdayIso(d) === 1 ? a : b, d));
    expect(computeChainStats(chain, group(rows), today)).toMatchObject({
      rate30d: 100, activeDays: 10, streak: { current: 10, best: 10 },
    });
  });

  it("R04 · se gana una sola protección cada dos éxitos consecutivos", () => {
    const calc = (...statuses: ("done" | "missed")[]) => computeHabitStreak(
      Object.fromEntries(statuses.reverse().map((s, i) => [shiftDate(today, -i), s])), daily, today);
    expect(calc("done").freeze).toBe(false);
    expect(calc("done", "missed").current).toBe(0);
    expect(calc("done", "done").freeze).toBe(true);
    expect(calc("done", "done", "missed")).toMatchObject({ current: 2, freeze: false });
    expect(calc("done", "done", "missed", "missed")).toMatchObject({ current: 0, best: 2 });
  });
});

it("R14 · recupera récords largos y recalcula una edición antigua sin cortar el historial", () => {
  const h = habit(a, { starts_on: "2020-01-01" });
  for (const length of [180, 450, 1250]) {
    const logs = group(Array.from({ length }, (_, i) => log(a, shiftDate(today, -i))));
    expect(habitStreak(h, logs, today)).toMatchObject({ current: length, best: length });
    logs.get(a)!.delete(shiftDate(today, 1 - length));
    expect(habitStreak(h, logs, today).best).toBe(length - 1);
    expect(habitStreak({ ...h, resets: [today] }, logs, today)).toMatchObject({ current: 1, best: length - 1 });
  }
});

it("R15 · dos cabezas comparten C y cada fecha respeta la composición de su rutina", () => {
  const c = "shared";
  const habits = [habit(a, { next_habit_id:c }), habit(b, { next_habit_id:c }), habit(c)];
  expect(buildHabitChains(habits).map(r => r.habits.map(h => h.id))).toEqual([[a,c],[b,c]]);
  const period = { valid_from: "2026-01-01", valid_until: null };
  const [chain] = buildHabitChains(habits, [{ ...period, id: "routine", name: "Mañana",
    source_head: null, chain_time: "morning", estimated: false, steps: [
      { ...period, position: 1, habit_id: a },
      { ...period, position: 2, habit_id: b, valid_until: today },
      { ...period, position: 2, habit_id: c, valid_from: today },
    ] }], today);
  expect(chain.habits.map(h => h.id)).toEqual([a,c]);
  const yesterday = shiftDate(today, -1);
  const logs = group([log(a,yesterday),log(b,yesterday),log(a),log(c)]);
  expect(chainDay(chain.habits, logs, yesterday, today, chain)).toBe("done");
  expect(computeChainStats(chain, logs, today).streak.current).toBe(2);
});

it("R16 · respeta la meta, los días y las pausas vigentes cuando se edita enero", () => {
  const version = { type: "build", tracking_mode: "count", target_count: 10, unit: null,
    days_active: daily, counters: [], estimated: false, valid_from: "2026-02-01" } as const;
  const h = habit(a, { versions: [{...version, counters: []},
    {...version, counters: [], target_count: 5, valid_from: "2026-01-01", days_active: [1]}],
    pauses: [{starts_on:"2026-01-12",ends_on:"2026-01-13"}] });
  const mark = (date: string) => applyCommand(habitAt(h, date), {status:"missed", count:4}, {kind:"increment",delta:1});
  expect(mark("2026-01-05")?.status).toBe("done");
  expect(mark("2026-02-05")?.status).toBe("missed");
  expect(isHabitActiveOn(h,"2026-01-06")).toBe(false);
  expect(isHabitActiveOn(h,"2026-01-12")).toBe(false);
  expect(isHabitActiveOn(h,"2026-02-12")).toBe(true);
});
