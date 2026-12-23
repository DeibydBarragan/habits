import { z } from "zod";
import { goalReached } from "./daily";
import type { Habit, HabitLog } from "@/lib/types";

// Legacy SQL supports only done/missed. Keep the partial flag in the existing
// JSONB payload, separate from numeric counter values at the storage boundary.
export const PARTIAL_KEY = "__habits_partial_v1";
export function decodeLog(row: Omit<HabitLog, "status" | "counts"> & { status: string; counts?: unknown }): HabitLog {
  const status = valueSchema.shape.status.parse(row.status);
  const counts = z.record(z.string(), quantity).parse(row.counts ?? {});
  const partial = row.status === "missed" && counts[PARTIAL_KEY] === 1;
  delete counts[PARTIAL_KEY];
  return { ...row, status, counts, partial };
}

export function encodeCounts(log: LogValue) {
  return log.partial ? { ...log.counts, [PARTIAL_KEY]: 1 } : { ...log.counts };
}

const quantity = z.number().int().min(0).max(2147483647);
export const counterKey = z.string().min(1).max(120).refine(k =>
  ![PARTIAL_KEY, "__proto__", "constructor", "prototype"].includes(k));
const valueSchema = z.object({
  status: z.enum(["done", "missed"]),
  partial: z.boolean().optional(),
  count: quantity.nullable(),
  counts: z.record(counterKey, quantity).nullable().optional(),
}).strict();
export type LogValue = z.infer<typeof valueSchema>;

export const commandSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("mark"), status: z.enum(["done", "missed"]) }).strict(),
  z.object({ kind: z.literal("set"), value: quantity, counterId: counterKey.optional() }).strict(),
  z.object({ kind: z.literal("increment"), delta: z.union([z.literal(1), z.literal(-1)]), counterId: counterKey.optional() }).strict(),
  z.object({ kind: z.literal("clear") }).strict(),
  z.object({ kind: z.literal("undo"), previous: valueSchema.nullable() }).strict(),
]);
export const writeSchema = z.object({
  operationId: z.uuid(), expected: z.uuid().nullable(), undoOf: z.uuid().optional(),
}).strict();
export type Write = z.infer<typeof writeSchema>;

const receiptRow = z.object({
  id: z.uuid(), user_id: z.uuid(), habit_id: z.uuid(), date: z.iso.date(), revision: z.uuid(),
  status: valueSchema.shape.status, count: quantity.nullable(), counts: z.record(z.string(), quantity).nullable(),
}).nullable();
export const receiptSchema = z.union([
  z.object({ error: z.literal("conflict") }),
  z.object({ row: receiptRow, previous: receiptRow }),
]);

export type LogCommand = z.infer<typeof commandSchema>;

export function snapshot(row?: HabitLog | null): LogValue | null {
  return row ? { status: row.status, count: row.count, counts: row.counts ?? {}, partial: !!row.partial } : null;
}

function counted(h: Habit, n: number | null, counts: Record<string, number>): LogValue {
  const reached = h.counters?.length
    ? h.counters.every(c => counts[c.id] != null && goalReached(h, counts[c.id], c.target_count))
    : n != null && h.target_count != null && goalReached(h, n, h.target_count);
  // A missing observation is not a zero. An exceeded maximum, however,
  // already settles an avoidance goal even if other measurements are absent.
  const exceeded = h.type === "avoid" && (h.counters?.length
    ? h.counters.some(c => counts[c.id] > c.target_count)
    : n != null && h.target_count != null && n > h.target_count);
  return { status: reached ? "done" : "missed", partial: !reached && !exceeded, count: n, counts };
}

// A manual decision changes the status only. Never fabricate a measurement.
export function applyCommand(h: Habit, prev: LogValue | null, cmd: LogCommand): LogValue | null {
  if (cmd.kind === "clear") return null;
  if (cmd.kind === "undo") {
    const old = cmd.previous;
    if (!old) return null;
    const keys = Object.keys(old.counts ?? {});
    if (keys.some(k => !h.counters?.some(c => c.id === k)) ||
        (h.tracking_mode !== "count" && (old.count != null || keys.length)) ||
        (old.partial && (old.status !== "missed" || h.tracking_mode !== "count" || !counted(h, old.count, old.counts ?? {}).partial))) {
      throw new Error("Invalid snapshot");
    }
    return old;
  }
  if (cmd.kind === "mark") {
    return { status: cmd.status, partial: false, count: prev?.count ?? null, counts: prev?.counts ?? {} };
  }
  if (h.tracking_mode !== "count") throw new Error("Not a counter");
  const amount = (previous: number) => quantity.parse(cmd.kind === "set" ? cmd.value
    : Math.max(0, previous + cmd.delta * (h.increment_by ?? 1)));
  const counters = h.counters ?? [];
  if (counters.length) {
    const id = cmd.counterId ?? (counters.length === 1 ? counters[0].id : undefined);
    if (!id || !counterKey.safeParse(id).success || !counters.some(c => c.id === id)) throw new Error("Unknown counter");
    const counts = { ...prev?.counts };
    counts[id] = amount(counts[id] ?? 0);
    return counted(h, null, counts);
  }
  if (cmd.counterId || h.target_count == null) throw new Error("Invalid counter");
  return counted(h, amount(prev?.count ?? 0), {});
}
