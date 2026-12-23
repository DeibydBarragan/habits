import { z } from "zod";
import {
  habitStart,
  isHabitActiveOn,
  monthBounds,
  shiftDate,
  weekdayIso,
  type Habit,
  type HabitLog,
} from "../types";

export const goalSchema = z
  .object({
    from: z.iso.date(),
    unit: z.enum(["day", "week", "month"]),
    target: z.int().min(1).max(31),
    limit: z.int().min(1).max(31),
    increase: z.int().min(0).max(30),
  })
  .refine((g) => g.limit >= g.target && (g.unit !== "week" || g.limit <= 7));
const clock = z.iso.time({ precision: -1 });
export const reminderSchema = z.object({
  time: clock,
  days: z.array(z.int().min(1).max(7)).min(1).max(7),
  zone: z
    .string()
    .max(100)
    .refine((zone) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: zone });
        return true;
      } catch {
        return false;
      }
    }),
  quietStart: clock,
  quietEnd: clock,
});
export const planSchema = z.object({
  goals: z.array(goalSchema),
  instructions: z.string().max(500),
  rest_seconds: z.int().min(0).max(3600),
  reminder: reminderSchema.nullable(),
});
export type Plan = z.infer<typeof planSchema>;
export type Goal = z.infer<typeof goalSchema>;
export type Reminder = z.infer<typeof reminderSchema>;
export type Pause = { starts_on: string; ends_on: string };
export const paused = (pauses: Pause[] | undefined, date: string) =>
  !!pauses?.some((p) => date >= p.starts_on && date <= p.ends_on);
export function goalAt(h: Habit, date: string) {
  return h.plan?.goals.reduce<Goal | undefined>(
    (last, g) => (g.from <= date && (!last || g.from > last.from) ? g : last),
    undefined,
  );
}
function monday(day: string) {
  return shiftDate(day, 1 - weekdayIso(day));
}
function monthIndex(day: string) {
  return Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7));
}
export function progress(h: Habit, rows: Map<string, HabitLog> | undefined, date: string, today: string) {
  const goal = goalAt(h, date);
  if (!goal || goal.unit === "day" || date < habitStart(h)) return null;
  const weekly = goal.unit === "week";
  const bounds = weekly
    ? { start: monday(date), end: shiftDate(monday(date), 6) }
    : monthBounds(date.slice(0, 7));
  const start = [habitStart(h), goal.from, bounds.start].sort().at(-1)!;
  const periods = weekly
    ? (Date.parse(bounds.start) - Date.parse(monday(goal.from))) / 604800000
    : monthIndex(date) - monthIndex(goal.from);
  const target = Math.min(goal.limit, goal.target + periods * goal.increase);
  let done = 0,
    eligible = 0,
    left = 0;
  for (let d = start; d <= bounds.end; d = shiftDate(d, 1)) {
    if (!isHabitActiveOn(h, d)) continue;
    eligible++;
    const row = rows?.get(d);
    if (d <= date && row?.status === "done" && !row.partial) done++;
    else if (d >= today && d >= date) left++;
  }
  const closed = bounds.end < today && date === bounds.end;
  const status = !eligible ? "rest" : !closed ? "pending" : done >= target ? "done" : "missed";
  return {
    start,
    end: bounds.end,
    unit: goal.unit,
    target,
    done,
    status,
    impossible: date === today && !!eligible && !closed && done + left < target,
  } as const;
}

export type Timer = { id: string; habitId: string; day: string; running: number | null; ms: number };
export function elapsed(t: Timer, now: number) {
  return t.ms + (t.running === null ? 0 : Math.max(0, now - t.running));
}
export function stopTimer(t: Timer, now: number) {
  return { ...t, ms: elapsed(t, now), running: null };
}
export function reminderDue(r: Reminder, now: Date, snooze: number, completed: boolean) {
  if (completed || snooze > now.getTime()) return false;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: r.zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  const time = parts.hour + ":" + parts.minute;
  const silent =
    r.quietStart <= r.quietEnd
      ? time >= r.quietStart && time < r.quietEnd
      : time >= r.quietStart || time < r.quietEnd;
  return (
    !silent && time >= r.time && r.days.includes(weekdayIso(parts.year + "-" + parts.month + "-" + parts.day))
  );
}
