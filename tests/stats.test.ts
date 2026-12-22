import { describe, expect, it } from "vitest";
import { buildHabitChains, computeChainStats } from "@/lib/chains";
import { computeHabitStreak } from "@/lib/streak";
import { shiftDate, weekdayIso } from "@/lib/types";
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
