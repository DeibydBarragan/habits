import { beforeEach, expect, it, vi } from "vitest";
import { changeLog } from "@/actions/logs";
import { loadMonth } from "@/actions/history";
import { readLogs } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { shiftDate } from "@/lib/types";
import { a, b, habit, log, owner, today } from "./fixtures";
import type { HabitLog } from "@/lib/types";
import { PARTIAL_KEY } from "@/lib/domain/logs";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/date-server", () => ({
  getServerCalendar: async () => ({ today: "2026-12-22", timeZone: "America/Bogota" }),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

type Client = Awaited<ReturnType<typeof createClient>>;
const h = habit(a, { created_at: "2026-12-23T01:00:00Z", tracking_mode: "count", target_count: 8 });
let stored: HabitLog | null;
const upsert = vi.fn((row: HabitLog) => { stored = row; });
const getUser = vi.fn(async () => ({ data: { user: { id: owner } } }));
const db = {
  auth: { getUser },
  from(table: string) {
    const filters: Record<string, string> = {};
    return {
      select() { return this; },
      match(fields: Record<string, string>) { Object.assign(filters, fields); return this; },
      eq(field: string, value: string) { filters[field] = value; return this; },
      maybeSingle() {
        const row = table === "habits" ? h : stored;
        const matches = row && Object.entries(filters).every(([k, v]) => Reflect.get(row, k) === v);
        return { data: matches ? row : null, error: null };
      },
      upsert(row: HabitLog) { upsert(row); return this; },
      single() { return { data: stored, error: null }; },
    };
  },
};
beforeEach(() => {
  stored = null;
  upsert.mockClear();
  vi.mocked(createClient).mockResolvedValue(db as unknown as Client);
});

it("R05 · la acción rechaza fechas inválidas, otros hábitos y días de descanso antes de escribir", async () => {
  const mark = { kind: "mark", status: "done" } as const;
  for (const d of ["2026-12-21", "2026-12-23", "2026-02-30"]) {
    expect(await changeLog(a, d, mark)).toHaveProperty("error");
  }
  expect(await changeLog(b, today, mark)).toHaveProperty("error");
  expect(await changeLog(a, today, { kind: "increment", delta: 1, counterId: "other" })).toHaveProperty("error");
  expect(await loadMonth("2026-12", b)).toBeNull();
  const original = h.days_active;
  try {
    h.days_active = [1];
    expect(await changeLog(a, today, mark)).toHaveProperty("error");
  } finally {
    h.days_active = original;
  }
  expect(upsert).not.toHaveBeenCalled();
  expect(await changeLog(a, today, mark)).toMatchObject({ row: { status: "done", count: null } });
});

it("R08 · un avance, un fallo manual y deshacer conservan la medición y el tipo de estado", async () => {
  const progress = await changeLog(a, today, { kind: "increment", delta: 1 });
  expect(progress).toMatchObject({ row: { count: 1, partial: true, counts: {} } });
  expect(upsert.mock.calls[0][0].counts).toEqual({ [PARTIAL_KEY]: 1 });
  const marked = await changeLog(a, today, { kind: "mark", status: "missed" });
  if ("error" in marked) throw Error(marked.error);
  expect(marked.row).toMatchObject({ count: 1, partial: false, counts: {} });
  expect(await changeLog(a, today, { kind: "undo", previous: marked.previous }))
    .toMatchObject({ row: { count: 1, partial: true, counts: {} } });
});

it("R09 · una página corta no equivale al final y un historial incompleto da error", async () => {
  const rows = [log(a), log(b)];
  const range = vi.fn((offset: number) => ({ data: rows.slice(offset, offset + 1), count: 2, error: null }));
  const query = {
    from() { return this; }, select() { return this; }, eq() { return this; },
    gte() { return this; }, lte() { return this; }, order() { return this; }, range,
  } as unknown as Client;
  expect(await readLogs(query, owner, today, today)).toHaveLength(2);
  expect(range).toHaveBeenCalledTimes(2);
  range.mockReturnValueOnce({ data: [], count: 2, error: null });
  await expect(readLogs(query, owner, today, today)).rejects.toThrow("Incomplete history");
});

it("R12 · la acción envía el identificador al RPC y nunca sustituye un conflicto por un upsert", async () => {
  vi.stubEnv("HABITS_PHASE3", "1");
  const rpc = vi.fn().mockResolvedValueOnce({ data: { error: "conflict" } })
    .mockResolvedValueOnce({ data: { row: { ...log(a), id: a, revision: b, counts: {} }, previous: null } });
  vi.mocked(createClient).mockResolvedValue({ ...db, rpc } as unknown as Client);
  const undo = { kind: "undo", previous: null } as const;
  const write = { operationId: a, expected: b, undoOf: owner };
  try {
    expect(await changeLog(a, today, undo, write)).toEqual({ error: "conflict" });
    expect(rpc).toHaveBeenCalledWith("apply_log_command", {
      p_habit: a, p_day: today, p_operation: a, p_expected: b, p_command: { kind: "undo", undoOf: owner },
    });
    expect(await changeLog(a, today, { kind: "increment", delta: 1 }, { operationId: b, expected: null }))
      .toMatchObject({ row: { revision: b } });
    expect(upsert).not.toHaveBeenCalled();
  } finally { vi.unstubAllEnvs(); }
});

it("R14 · conserva 2250 registros incluso con páginas limitadas a 137 filas", async () => {
  const rows = Array.from({ length: 450 }, (_, i) =>
    Array.from({ length: i < 180 ? 11 : 1 }, (_, j) => log(String(j), shiftDate("2024-01-01", i)))).flat();
  const query = {
    from() { return this; }, select() { return this; }, eq() { return this; },
    gte() { return this; }, lte() { return this; }, order() { return this; },
    range(offset: number) { return { data: rows.slice(offset, offset + 137), count: rows.length }; },
  } as unknown as Client;
  const result = await readLogs(query, owner, "2024-01-01", "2025-03-25", "summary");
  expect(result).toHaveLength(2250);
  expect(result.filter(row => row.date.startsWith("2024-02"))).toHaveLength(11 * 29);
});
