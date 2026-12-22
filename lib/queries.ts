import { createClient } from "@/lib/supabase/server";
import { habitStart, type Habit, type HabitCategory, type HabitLog } from "@/lib/types";

import { decodeLog } from "@/lib/domain/logs";
import { historyStart } from "@/lib/streak";
import { getServerCalendar } from "@/lib/date-server";

export async function getUserAndProfile() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, profile: null };
  const { data: profile } = await supabase.from("profiles").select("name").eq("id", user.id).maybeSingle();
  return { supabase, user, profile: profile as { name: string | null } | null };
}

type Client = Awaited<ReturnType<typeof createClient>>;

export async function readLogs(supabase: Client, owner: string, start: string, end: string) {
  const rows: HabitLog[] = [];
  // A short page can be the project's row cap. Confirm completeness before editing.
  for (;;) {
    const { data, error, count } = await supabase.from("habit_logs")
      .select("id,user_id,habit_id,date,status,count,counts", { count: "exact" })
      .eq("user_id", owner).gte("date", start).lte("date", end)
      .order("date").order("habit_id").range(rows.length, rows.length + 499);
    if (error || !data || count == null) throw new Error("History unavailable");
    rows.push(...data.map(decodeLog));
    if (rows.length === count) return rows;
    if (!data.length || rows.length > count) throw new Error("Incomplete history");
  }
}

export async function getHabitsData(supabase: Client, owner: string) {
  const { timeZone, today } = await getServerCalendar();
  const [habitsResult, categoriesResult, rows] = await Promise.all([
    supabase.from("habits").select("*").eq("user_id", owner).eq("archived", false).order("created_at"),
    supabase.from("habit_categories").select("*").eq("user_id", owner).order("name"),
    readLogs(supabase, owner, historyStart(today), today),
  ]);
  if (habitsResult.error || categoriesResult.error) throw new Error("Agenda unavailable");
  const habits: Habit[] = habitsResult.data.map((h: Habit) => ({ ...h, starts_on: habitStart(h, timeZone) }));
  const byHabit = new Map<string, Map<string, HabitLog>>();
  for (const row of rows) {
    if (!byHabit.has(row.habit_id)) byHabit.set(row.habit_id, new Map());
    byHabit.get(row.habit_id)!.set(row.date, row);
  }
  return { habits, categories: categoriesResult.data as HabitCategory[], byHabit, today, timeZone };
}
