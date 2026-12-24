"use server";
import { session, refreshHabits } from "@/lib/mutations";
import { suggestedHour, preferences, preferencesSchema, calendar, type Preferences } from "@/lib/personal";
import { getHabitsData } from "@/lib/queries";
import { revalidatePath } from "next/cache";
import { shiftDate } from "@/lib/types";
import { z } from "zod";

export async function savePreferences(owner: string, input: Preferences) {
  const prefs = preferencesSchema.safeParse(input);
  const { user, db } = await session();
  if (!user || user.id !== owner || !prefs.success) return false;
  const { data, error } = await db.rpc("save_personal_preferences", { p_settings: prefs.data });
  if (error || !data) return false;
  revalidatePath("/ajustes");
  refreshHabits();
  return true;
}

export async function dailyNote(
  owner: string,
  day: string,
  edit?: { body: string; revision: string | null },
) {
  const { user, db } = await session();
  if (!user || user.id !== owner || !z.iso.date().safeParse(day).success) return null;
  const table = db.from("daily_notes");
  if (edit === undefined) {
    const { data, error } = await table
      .select("body,revision")
      .eq("user_id", owner)
      .eq("day", day)
      .maybeSingle();
    return error ? null : (data ?? { body: "", revision: null });
  }
  const parsed = z
    .object({ body: z.string().trim().max(2000), revision: z.uuid().nullable() })
    .safeParse(edit);
  if (!parsed.success) return null;
  const { body, revision } = parsed.data;
  if (!body && !revision) return { body: "", revision: null };
  const request = revision
    ? (body ? table.update({ body, revision: crypto.randomUUID() }) : table.delete())
        .eq("user_id", owner)
        .eq("day", day)
        .eq("revision", revision)
    : table.insert({ user_id: owner, day, body });
  const { data, error } = await request.select("body,revision").single();
  return error || !data ? null : body ? data : { body: "", revision: null };
}

export async function exportCalendar(owner: string) {
  const { user, db } = await session();
  if (!user || user.id !== owner) return null;
  const { habits, today } = await getHabitsData(db, owner, { day: "" });
  return calendar(habits, today);
}

export async function suggestTime(owner: string, id: string) {
  const { user, db } = await session();
  if (!user || user.id !== owner || !z.uuid().safeParse(id).success) return null;
  const profile = await db.from("profiles").select("preferences").eq("id", owner).single();
  if (!preferences(profile.data?.preferences).suggest) return null;
  const { habits, today, timeZone } = await getHabitsData(db, owner, { day: "" });
  const habit = habits.find((h) => h.id === id);
  const r = habit?.plan?.reminder;
  if (!habit || !r || r.zone !== timeZone) return null;
  const { data, error } = await db
    .from("habit_logs")
    .select("date,updated_at")
    .eq("user_id", owner)
    .eq("habit_id", id)
    .eq("status", "done")
    .gte("date", shiftDate(today, -28))
    .lt("date", today);
  if (error || !data) throw Error("history unavailable");
  return suggestedHour(habit, r, data);
}
