import { expect, it } from "vitest";
import { a, group, habit, log } from "./fixtures";
import { elapsed, progress, stopTimer, reminderDue, type Plan } from "@/lib/domain/plans";
import { habitRate30, chainDay } from "@/lib/domain/daily";
import { habitStreak } from "@/lib/streak";
import { series } from "@/lib/reports";
const plan: Plan = {
  goals: [{ from: "2026-03-02", unit: "week", target: 3, increase: 1, limit: 5 }],
  instructions: "",
  rest_seconds: 10,
  reminder: null,
};
const h = habit(a, { starts_on: "2026-03-02", plan });
const rows = group(["02", "04"].map((d) => log(a, "2026-03-" + d)));

it("R22 · dos de tres queda pendiente y genera un solo fallo al cerrar", () => {
  expect(progress(h, rows.get(a), "2026-03-05", "2026-03-05")).toMatchObject({
    done: 2,
    target: 3,
    status: "pending",
  });
  expect(habitRate30(h, rows, "2026-03-08").total).toBe(0);
  expect(habitRate30(h, rows, "2026-03-09")).toMatchObject({ total: 1, done: 0 });
  expect(progress(h, rows.get(a), "2026-03-09", "2026-03-09")?.target).toBe(4);
  const complete = group(["02", "04", "05"].map((d) => log(a, "2026-03-" + d)));
  expect(habitStreak(h, complete, "2026-03-09")).toMatchObject({ current: 1, unit: "week" });
});
it("R22 · vacaciones completas y parciales, sin afectar hábitos compartidos", () => {
  const pauses = [{ starts_on: "2026-03-02", ends_on: "2026-03-08" }];
  expect(habitRate30({ ...h, pauses }, rows, "2026-03-09").total).toBe(0);
  const partial = { ...h, pauses: [{ starts_on: "2026-03-03", ends_on: "2026-03-08" }] };
  expect(progress(partial, rows.get(a), "2026-03-02", "2026-03-02")).toMatchObject({
    impossible: true,
    target: 3,
  });
  expect(
    chainDay([h], rows, "2026-03-02", "2026-03-09", {
      id: a,
      headId: a,
      name: "A",
      habits: [h],
      routine: {
        id: a,
        source_head: null,
        valid_from: "2026-03-01",
        valid_until: null,
        name: "A",
        chain_time: null,
        estimated: false,
        steps: [],
        pauses,
      },
    }),
  ).toBe("rest");
});
it("R22 · cambio de versión mensual, unidades y exportación", () => {
  const monthly = {
    ...h,
    plan: {
      ...plan,
      goals: [...plan.goals, { ...plan.goals[0], unit: "month" as const, from: "2026-04-01", target: 2 }],
    },
  };
  expect(progress(monthly, undefined, "2026-04-30", "2026-05-01")).toMatchObject({
    end: "2026-04-30",
    target: 2,
    status: "missed",
  });
  expect(
    series(monthly, undefined, rows, "2026-05-01", { start: "2026-05-01", end: "2026-05-01" })[0].steps[0],
  ).toMatchObject({ goalTarget: 3, goalUnit: "month" });
});
it("R23 · suspender, recargar y pausar no duplica tiempo", () => {
  const timer = { id: a, habitId: a, day: "2026-03-02", running: 1000, ms: 0 };
  const stopped = stopTimer(JSON.parse(JSON.stringify(timer)), 61000);
  expect(elapsed(stopped, 90000)).toBe(60000);
  expect(elapsed({ ...stopped, running: 90000 }, 92000)).toBe(62000);
});
it("R24 · zona, silencio nocturno, posposición y cancelación", () => {
  const r = { time: "09:00", days: [1], zone: "America/Bogota", quietStart: "22:00", quietEnd: "07:00" };
  const t = new Date("2026-03-02T14:00:00Z");
  expect(reminderDue(r, t, 0, false)).toBe(true);
  expect(reminderDue(r, t, +t + 600000, false)).toBe(false);
  expect(reminderDue(r, new Date(+t + 600000), 0, true)).toBe(false);
  expect(reminderDue(r, new Date("2026-03-03T03:00:00Z"), 0, false)).toBe(false);
});
