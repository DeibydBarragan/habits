import { cache } from "react";
import { progress } from "./domain/plans";
import { reportPeriod, previousPeriod } from "./reports";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { decodeHabit, modelSchema } from "@/lib/domain/validation";
import {
  type Habit,
  type HabitLog,
  type Routine,
  habitStart,
  isISODate,
  shiftDate,
  toLocalISODate,
} from "@/lib/types";

import { decodeLog } from "@/lib/domain/logs";

import { getServerCalendar } from "@/lib/date-server";

export const getUserAndProfile = cache(async function getUserAndProfile() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (
    authError &&
    authError.name !== "AuthSessionMissingError" &&
    authError.status !== 401 &&
    authError.status !== 403
  )
    throw authError;
  if (!user) return { supabase, user: null, profile: null };
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("name")
    .eq("id", user.id)
    .maybeSingle();
  if (error) console.warn("habits.profile.read_failed");
  return { supabase, user, profile, profileFailed: !!error };
});

type Client = Awaited<ReturnType<typeof createClient>>;

export async function getJournalCalendar(db: Client) {
  if (process.env.HABITS_PHASE3 === "1") {
    const { data, error } = await db.rpc("journal_model");
    if (error) throw error;
    if (data !== null) {
      const model = modelSchema.parse(data);
      return { model, timeZone: model.zone, today: toLocalISODate(new Date(), model.zone) };
    }
  }
  return { model: null, ...(await getServerCalendar()) };
}

export async function readLogs(
  supabase: Client,
  owner: string,
  start: string,
  end: string,
  mode: "legacy" | "versioned" | "summary" = "legacy",
) {
  const rows: HabitLog[] = [];
  let total: number | undefined;
  const seen = new Set<string>();
  // A short page can be the project's row cap. Confirm completeness before editing.
  for (;;) {
    const table = supabase.from("habit_logs");
    const select =
      mode === "summary"
        ? table.select("id,user_id,habit_id,date,status", { count: "exact" })
        : mode === "versioned"
          ? table.select("id,user_id,habit_id,date,status,count,counts,revision", { count: "exact" })
          : table.select("id,user_id,habit_id,date,status,count,counts", { count: "exact" });
    const { data, error, count } = await select
      .eq("user_id", owner)
      .gte("date", start)
      .lte("date", end)
      .order("date")
      .order("habit_id")
      .range(rows.length, rows.length + 499);
    if (error || !data || count == null) throw new Error("History unavailable");
    total ??= count;
    if (total !== count) throw new Error("History changed during read");
    for (const row of data) {
      const key = row.date + row.habit_id;
      if (seen.has(key) || row.user_id !== owner) throw new Error("Inconsistent history");
      seen.add(key);
      rows.push(decodeLog({ count: null, ...row }));
    }
    if (rows.length === count) return rows;
    if (!data.length || rows.length > count) throw new Error("Incomplete history");
  }
}

const summarySchema = z.record(z.uuid(), z.record(z.iso.date(), z.uuid()));

async function readSummary(db: Client, owner: string, before: string) {
  const { data, error } = await db.rpc("journal_summary", { p_before: before });
  if (error) throw error;
  return Object.entries(summarySchema.parse(data)).flatMap(([habit_id, dates]) =>
    Object.entries(dates).map(
      ([date, id]): HabitLog => ({
        id,
        user_id: owner,
        habit_id,
        date,
        status: "done",
        count: null,
      }),
    ),
  );
}

type View = { day?: string; report?: Record<string, string | string[] | undefined> };

export async function getHabitsData(supabase: Client, owner: string, view: View = {}) {
  try {
    return await readAgenda(supabase, owner, view);
  } catch (error) {
    // Only fixed identifiers go to deployment logs. Database errors can contain row values.
    console.warn(
      "habits.agenda.read_failed",
      view.day !== undefined ? "today" : view.report ? "reports" : "habits",
    );
    throw error;
  }
}

async function readAgenda(supabase: Client, owner: string, view: View) {
  const [{ timeZone, today, model }, habitsResult, categoriesResult] = await Promise.all([
    getJournalCalendar(supabase),
    supabase.from("habits").select("*", { count: "exact" }).eq("user_id", owner).order("created_at"),
    supabase.from("habit_categories").select("*").eq("user_id", owner).order("name"),
  ]);
  if (habitsResult.error || categoriesResult.error) throw new Error("Agenda unavailable");
  if (habitsResult.count !== habitsResult.data.length) throw new Error("Incomplete habits");
  const historical = new Set(model?.steps.map((step) => step.habit_id));
  const all = habitsResult.data
    .filter((row) => !row.archived || historical.has(row.id))
    .map((row): Habit => {
      const h = decodeHabit(row, timeZone);
      if (!model) return h;
      const versions = model.versions.filter((v) => v.habit_id === h.id);
      const first = versions.at(-1);
      if (!first) throw new Error("Missing history");
      return {
        ...h,
        plan: model.plans.find((p) => p.habit_id === h.id),
        sessions: model.sessions.filter((s) => s.habit_id === h.id),
        versions,
        starts_on: first.valid_from,
        pauses: model.pauses.filter((p) => p.habit_id === h.id),
        resets: model.resets.filter((r) => r.habit_id === h.id).map((r) => r.reset_on),
      };
    });
  const habits = all.filter((h) => !h.archived);
  const routines: Routine[] | undefined = model?.chains.map((c) => {
    const steps = model.steps.filter((s) => s.chain_id === c.id);
    const archivedMembers = all.filter((h) => h.archived && steps.some((s) => s.habit_id === h.id));
    return { ...c, steps, archivedMembers };
  });
  const first = all.reduce((start, h) => (habitStart(h) < start ? habitStart(h) : start), today);
  let start = shiftDate(today, -29),
    end = today;
  const selected = isISODate(view.day) && view.day <= today ? view.day : today;
  const query = view.report;
  if (view.day !== undefined) {
    // A flexible goal needs earlier completions in the same week or month.
    end = selected;
    start = habits.reduce((min, h) => {
      const from = progress(h, undefined, selected, today)?.start;
      return from && from < min ? from : min;
    }, selected);
  } else if (query) {
    const beginning = habits.reduce(
      (d, h) => (habitStart(h) < d ? habitStart(h) : d),
      routines?.reduce((d, r) => (r.valid_from < d ? r.valid_from : d), today) ?? today,
    );
    const period = reportPeriod(String(query.range), today, beginning, String(query.from), String(query.to));
    start = previousPeriod(period).start;
    end = period.end;
  }
  const pages = await Promise.all([
    readLogs(supabase, owner, start, end, model ? "versioned" : "legacy"),
    view.day !== undefined || first >= start
      ? []
      : model
        ? readSummary(supabase, owner, start)
        : readLogs(supabase, owner, first, shiftDate(start, -1), "summary"),
  ]);
  const byHabit = new Map<string, Map<string, HabitLog>>();
  for (const rows of pages)
    for (const row of rows) {
      if (!byHabit.has(row.habit_id)) byHabit.set(row.habit_id, new Map());
      byHabit.get(row.habit_id)!.set(row.date, row);
    }
  const archived = habitsResult.data
    .filter((h) => h.archived)
    .map((h) => ({ id: h.id, name: h.name, trash: !!h.trashed_at }));
  return { habits, archived, routines, categories: categoriesResult.data, byHabit, today, timeZone };
}
