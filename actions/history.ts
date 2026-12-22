"use server";

import { getServerCalendar } from "@/lib/date-server";
import { readLogs } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { isISODate, monthBounds } from "@/lib/types";

export async function loadMonth(month: string, owner: string) {
  if (typeof month !== "string" || !isISODate(month + "-01")) return null;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.id !== owner) return null;
  const { today } = await getServerCalendar();
  const { start, end } = monthBounds(month);
  if (start > today) return null;
  try {
    return await readLogs(supabase, user.id, start, end > today ? today : end);
  } catch {
    return null;
  }
}
