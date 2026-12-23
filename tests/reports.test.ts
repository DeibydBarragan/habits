import { expect, it } from "vitest";
import { csv, metrics, previousPeriod, reportPeriod, score, series, variation } from "@/lib/reports";
import { a, habit, today, group, log } from "./fixtures";

it("R21 · omite comparaciones sin denominador y excluye el día pendiente", () => {
  const h = habit(a, { starts_on: today });
  const period = reportPeriod("7", today, today);
  const empty = series(h, undefined, new Map(), today, period);
  expect(score(empty)).toEqual({ done: 0, total: 0, rate: null });
  const done = series(h, undefined, group([log(a)]), today, period);
  expect(variation(done, empty)).toBeNull();
  expect(variation(empty, done)).toBeNull();
  expect(previousPeriod(period)).toEqual({ start: "2026-12-09", end: "2026-12-15" });
});

it("R20 · agrupa unidades de la versión vigente y distingue días registrados de logrados", () => {
  const h = habit(a, { name: '=1,"dos"', tracking_mode: "count", unit: "km", target_count: 5 });
  const days = series(
    h,
    undefined,
    group([log(a, "2026-12-21", { status: "missed", partial: true, count: 2 }), log(a, today, { count: 6 })]),
    today,
    { start: "2026-12-21", end: today },
  );
  expect(metrics(days)).toMatchObject({
    recovered: 1,
    partial: 1,
    units: [{ unit: "km", sum: 8, avg: 4, achieved: 6 }],
  });
  expect(csv(days.flatMap((d) => d.steps))).toContain(`"'=1,""dos"""`);
});

it("los meses y años cierran en su último día o en hoy", () => {
  expect(reportPeriod("month", today, today, undefined, "2024-02-10").end).toBe("2024-02-29");
  expect(reportPeriod("year", today, today).end).toBe(today);
  expect(reportPeriod("custom", today, today, "2027-01-01", today).range).toBe("30");
});

it("R20 · los contadores comparten un solo día y respetan los cambios de unidad", () => {
  const common = { estimated: false, type: "build" as const, days_active: [1,2,3,4,5,6,7],
    tracking_mode: "count" as const, target_count: 1, unit: null };
  const h = habit(a, { versions: [
    { ...common, valid_from: today, counters: [
      { id: "x", name: "Uno", target_count: 1, unit: "km" },
      { id: "y", name: "Dos", target_count: 1, unit: "km" },
    ] },
    { ...common, valid_from: "2026-01-01", counters: [], unit: "m" },
  ] });
  const days = series(h, undefined, group([
    log(a, "2026-12-21", { count: 40 }),
    log(a, today, { counts: { x: 1, y: 2 } }),
  ]), today, { start: "2026-12-21", end: today });
  expect(score(days)).toMatchObject({ done: 2, total: 2 });
  expect(metrics(days).units).toMatchObject([{ unit: "m", sum: 40 }, { unit: "km", sum: 3, avg: 3 }]);
  expect(days[1].steps.map(s => s.counterId)).toEqual(["x", "y"]);
});
