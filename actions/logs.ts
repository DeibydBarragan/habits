"use server";

import { revalidatePath } from "next/cache";
import { decodeHabit, idSchema } from "@/lib/domain/validation";
import { createClient } from "@/lib/supabase/server";
import { getServerCalendar } from "@/lib/date-server";
import { canEditDay, isISODate, type HabitLog } from "@/lib/types";
import { writeSchema, receiptSchema, type Write, applyCommand, commandSchema, decodeLog, encodeCounts, snapshot, type LogCommand, type LogValue } from "@/lib/domain/logs";

export async function changeLog(habitId: string, date: string, command: LogCommand, write?: Write, owner?:string): Promise<
  { error: "auth" | "saveFail" | "conflict" } | { row: HabitLog | null; previous: LogValue | null }
> {
  const parsed = commandSchema.safeParse(command);
  if (!parsed.success || !idSchema.safeParse(habitId).success || !isISODate(date)) return { error: "saveFail" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || (owner!==undefined && owner!==user.id)) return { error: "auth" };
  if (write) {
    const request = writeSchema.safeParse(write);
    if (process.env.HABITS_PHASE3 !== "1" || !request.success) return { error: "saveFail" };
    const { operationId, expected, undoOf } = request.data;
    if ((parsed.data.kind === "undo") !== !!undoOf) return { error: "saveFail" };
    const { data, error } = await supabase.rpc("apply_log_command", {
      p_habit: habitId, p_day: date, p_operation: operationId, p_expected: expected,
      p_command: parsed.data.kind === "undo" ? { kind: "undo", undoOf } : parsed.data,
    });
    const receipt = receiptSchema.safeParse(data);
    if (error || !receipt.success) return { error: "saveFail" };
    if ("error" in receipt.data) return receipt.data;
    const { row, previous } = receipt.data;
    if ([row, previous].some(r => r && (r.user_id !== user.id || r.habit_id !== habitId || r.date !== date))) {
      return { error: "saveFail" };
    }
    for (const path of ["/hoy", "/informes", "/habitos"]) revalidatePath(path);
    return { row: row && decodeLog(row), previous: previous && snapshot(decodeLog(previous)) };
  }
  if (process.env.HABITS_PHASE3 === "1") {
    const enabled = await supabase.rpc("journal_enabled");
    if (enabled.error || enabled.data !== false) return { error: "saveFail" };
  }
  const { today, timeZone } = await getServerCalendar();
  const { data, error } = await supabase.from("habits").select("*")
    .eq("id", habitId).eq("user_id", user.id).maybeSingle();
  if (error || !data) return { error: "saveFail" };
  const habit = decodeHabit(data, timeZone);
  if (!canEditDay(habit, date, today)) return { error: "saveFail" };

  const where = { user_id: user.id, habit_id: habitId, date };
  const existing = await supabase.from("habit_logs").select("*").match(where).maybeSingle();
  if (existing.error) return { error: "saveFail" };
  const previous = existing.data ? snapshot(decodeLog(existing.data)) : null;
  let value: LogValue | null;
  try {
    value = applyCommand(habit, previous, parsed.data);
  } catch {
    return { error: "saveFail" };
  }

  let row: HabitLog | null = null;
  if (value) {
    const saved = await supabase.from("habit_logs").upsert({
      ...where, status: value.status, count: value.count,
      counts: encodeCounts(value), updated_at: new Date().toISOString(),
    }, { onConflict: "habit_id,date" }).select("*").single();
    if (saved.error || !saved.data) return { error: "saveFail" };
    row = decodeLog(saved.data);
  } else {
    const deleted = await supabase.from("habit_logs").delete().match(where).select("id");
    if (deleted.error || (previous && !deleted.data?.length)) return { error: "saveFail" };
  }
  for (const path of ["/hoy", "/informes", "/habitos"]) revalidatePath(path);
  return { row, previous };
}
