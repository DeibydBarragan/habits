"use server";

import { getJournalCalendar, readLogs } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { isISODate, monthBounds } from "@/lib/types";

export async function loadMonth(month: string, owner: string) {
  if (typeof month !== "string" || !isISODate(month + "-01")) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.id !== owner) return null;
  try {
    const { today, model } = await getJournalCalendar(supabase);
    const { start, end } = monthBounds(month);
    if (start > today) return null;
    return await readLogs(
      supabase,
      user.id,
      start,
      end > today ? today : end,
      model ? "versioned" : "legacy",
    );
  } catch {
    return null;
  }
}

export async function confirmReportOwner(owner: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return !!user && user.id === owner;
}

export async function exportJournal(owner: string, includeNotes = false) {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user || user.id !== owner) return null;
  const { model, timeZone } = await getJournalCalendar(db);
  const [habits, categories, logs] = await Promise.all([
    db.from("habits").select("*", { count: "exact" }).eq("user_id", user.id),
    db.from("habit_categories").select("*", { count: "exact" }).eq("user_id", user.id),
    readLogs(db, user.id, "1000-01-01", "9999-12-31", model ? "versioned" : "legacy"),
  ]);
  if (
    !habits.data ||
    !categories.data ||
    habits.count !== habits.data.length ||
    categories.count !== categories.data.length
  )
    return null;
  const journal = { timeZone, habits: habits.data, categories: categories.data, model, logs };
  if (includeNotes !== true) return journal;
  const notes: { day: string; body: string }[] = [];
  let total: number | undefined;
  do {
    const { data, error, count } = await db
      .from("daily_notes")
      .select("day,body", { count: "exact" })
      .eq("user_id", owner)
      .order("day")
      .range(notes.length, notes.length + 499);
    if (error || !data || count === null || (!data.length && count > notes.length)) return null;
    total ??= count;
    if (total !== count) return null;
    notes.push(...data);
  } while (notes.length < total);
  if (new Set(notes.map((n) => n.day)).size !== total) return null;
  return { ...journal, notes };
}
