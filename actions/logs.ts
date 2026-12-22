"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getServerCalendar } from "@/lib/date-server";
import { canEditDay, habitStart, isISODate, type Habit, type HabitLog } from "@/lib/types";
import { applyCommand, commandSchema, decodeLog, encodeCounts, snapshot, type LogCommand, type LogValue } from "@/lib/domain/logs";

export async function changeLog(habitId: string, date: string, command: LogCommand): Promise<
  { error: "auth" | "saveFail" } | { row: HabitLog | null; previous: LogValue | null }
> {
  const parsed = commandSchema.safeParse(command);
  if (!parsed.success || !z.uuid().safeParse(habitId) || !isISODate(date)) return { error: "saveFail" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "auth" };
  const { today, timeZone } = await getServerCalendar();
  const { data, error } = await supabase.from("habits").select("*")
    .eq("id", habitId).eq("user_id", user.id).maybeSingle();
  if (error || !data) return { error: "saveFail" };
  const habit: Habit = { ...data, starts_on: habitStart(data, timeZone) };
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
