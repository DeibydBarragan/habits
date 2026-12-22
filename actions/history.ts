"use server";

import { getJournalCalendar, readLogs } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { isISODate, monthBounds } from "@/lib/types";

export async function loadMonth(month: string, owner: string) {
  if (typeof month !== "string" || !isISODate(month + "-01")) return null;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.id !== owner) return null;
  try {
    const { today, model } = await getJournalCalendar(supabase);
    const { start, end } = monthBounds(month);
    if (start > today) return null;
    return await readLogs(supabase, user.id, start, end > today ? today : end, model ? "versioned" : "legacy");
  } catch {
    return null;
  }
}
