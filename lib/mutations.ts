import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "./result";

export async function session() {
  const db = await createClient();
  const { data: { user }, error } = await db.auth.getUser();
  return { db, user: error ? null : user };
}

export function refreshHabits(): ActionResult {
  for (const path of ["/hoy", "/habitos", "/informes"]) revalidatePath(path);
  return { ok: true };
}
