import { describe, it, expect, vi, afterEach } from "vitest";
import { habitDay, habitRate30, chainDay } from "@/lib/domain/daily";
import { applyCommand, commandSchema, decodeLog, encodeCounts, snapshot } from "@/lib/domain/logs";
import { canEditDay, habitStart, isISODate, monthBounds, toLocalISODate } from "@/lib/types";
import { a, group, habit, log, today } from "./fixtures";

afterEach(() => vi.useRealTimers());

describe("R05 · calendario local", () => {
  it("interpreta las 20 h de Bogotá como el 22 de diciembre", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-23T01:00:00Z"));
    const zone = "America/Bogota";
    const h = habit(a, { created_at: new Date().toISOString(), days_active: [2] });
    h.starts_on = habitStart(h, zone);
    expect(toLocalISODate(new Date(), zone)).toBe(today);
    expect(h.starts_on).toBe(today);
    expect(canEditDay(h, today, today)).toBe(true);
    expect(habitRate30(h, group([log(a)]), today)).toMatchObject({ done: 1, total: 1, pct: 100 });
    for (const date of ["2026-12-15", "2026-12-21", "2026-12-29", "2026-02-30", "2026-13-01", "x"]) {
      expect(canEditDay(h, date, today)).toBe(false);
    }
    expect(canEditDay(h, "2026-12-23", "2026-12-24")).toBe(false);
  });

  it("comprueba meses, años bisiestos y días reales", () => {
    expect(monthBounds("2024-02").end).toBe("2024-02-29");
    expect(monthBounds("2026-12").end).toBe("2026-12-31");
    expect(isISODate("2026-02-29")).toBe(false);
    expect(isISODate("2026-04-31")).toBe(false);
    expect(isISODate("2026-00-01")).toBe(false);
  });
});

describe("R08 · mediciones y decisiones", () => {
  const h = habit(a, { tracking_mode: "count", target_count: 8 });
  const increment = { kind: "increment", delta: 1 } as const;

  it("incluye el avance parcial en el promedio y lo resuelve al cerrar el día", () => {
    const value = applyCommand(h, snapshot(log(a, today, { count: 3 })), increment)!;
    const row = decodeLog(log(a, today, { status: value.status, count: value.count, counts: encodeCounts(value) }));
    expect(row.counts).toEqual({});
    const logs = group([log(a, "2026-12-21", { count: 8 }), row]);
    expect(habitRate30(h, logs, today).avg).toBe(6);
    expect(habitDay(h, today, today, row)).toBe("progress");
    expect(chainDay([h], logs, today, today)).toBe("progress");
    expect(habitDay(h, today, "2026-12-23", row)).toBe("missed");
    const missed = applyCommand(h, value, { kind: "mark", status: "missed" });
    expect(missed).toMatchObject({ partial: false, count: 4, status: "missed" });
    expect(applyCommand(h, missed, { kind: "undo", previous: value })).toEqual(value);
  });

  it("mantiene minutos y páginas separados sin fabricar mediciones al marcar", () => {
    const multi = { ...h, counters: [
      { id: "time", name: "Tiempo", target_count: 20, unit: "min" },
      { id: "pages", name: "Lectura", target_count: 10, unit: "páginas" },
    ] };
    const prev = snapshot(log(a, today, { counts: { time: 20, pages: 8 } }));
    const next = applyCommand(multi, prev, { ...increment, counterId: "pages" })!;
    expect(next).toMatchObject({ count: null, counts: { time: 20, pages: 9 }, partial: true });
    expect(applyCommand(multi, next, { ...increment, counterId: "pages" })?.status).toBe("done");
    for (const status of ["done", "missed"] as const) {
      expect(applyCommand(multi, next, { kind: "mark", status })?.counts).toEqual(next.counts);
    }
    expect(applyCommand(h, null, { kind: "mark", status: "done" })?.count).toBeNull();
    expect(() => applyCommand(multi, prev, increment)).toThrow();
    expect(() => applyCommand(multi, prev, { ...increment, counterId: "unknown" })).toThrow();
  });

  it("no interpreta un subcontador de evitación sin medir como cero", () => {
    const avoid = habit(a, { type: "avoid", tracking_mode: "count", counters: [
      { id: "one", name: "A", target_count: 1 }, { id: "two", name: "B", target_count: 1 },
    ] });
    const first = applyCommand(avoid, null, { ...increment, counterId: "one" });
    expect(first?.partial).toBe(true);
    expect(applyCommand(avoid, first, { ...increment, counterId: "one" }))
      .toMatchObject({ status: "missed", partial: false });
    expect(applyCommand(avoid, first, { ...increment, counterId: "two" }))
      .toMatchObject({ status: "done", partial: false });
  });

  it("aplica el máximo de evitación y rechaza cantidades inválidas", () => {
    const avoid = habit(a, {type: "avoid", tracking_mode: "count", target_count: 2});
    const two = applyCommand(avoid, snapshot(log(a, today, {count: 1})), increment);
    expect(two?.status).toBe("done");
    expect(applyCommand(avoid, two, increment)).toMatchObject({status: "missed", partial: false});
    for (const n of [-1, 1.5, NaN, Infinity, 2147483648]) {
      expect(commandSchema.safeParse({kind:"undo", previous:{status:"done", count:n}}).success).toBe(false);
    }
    expect(commandSchema.safeParse({...increment, delta: 2} ).success).toBe(false);
  });
});
