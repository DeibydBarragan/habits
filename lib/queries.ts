import { createClient } from "@/lib/supabase/server";
import { decodeHabit } from "@/lib/domain/validation";
import { type HabitLog } from "@/lib/types";

import { decodeLog } from "@/lib/domain/logs";
import { historyStart } from "@/lib/streak";
import { getServerCalendar } from "@/lib/date-server";

export async function getUserAndProfile() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError && authError.name !== "AuthSessionMissingError" && authError.status !== 401 && authError.status !== 403) throw authError;
  if (!user) return { supabase, user: null, profile: null };
  const { data: profile, error } = await supabase.from("profiles").select("name").eq("id", user.id).maybeSingle();
  return { supabase, user, profile, profileFailed: !!error };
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
  const habits = habitsResult.data.map(h => decodeHabit(h, timeZone));
  const byHabit = new Map<string, Map<string, HabitLog>>();
  for (const row of rows) {
    if (!byHabit.has(row.habit_id)) byHabit.set(row.habit_id, new Map());
    byHabit.get(row.habit_id)!.set(row.date, row);
  }
  return { habits, categories: categoriesResult.data, byHabit, today, timeZone };
}
