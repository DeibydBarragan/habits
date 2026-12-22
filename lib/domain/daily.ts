import { habitStart, isHabitActiveOn, shiftDate, type Habit, type HabitLog } from "@/lib/types";

export type Logs = Map<string, Map<string, HabitLog>>;
export type Day = "done" | "missed" | "pending" | "progress" | "rest" | "future";

export function goalReached(h: Habit, value: number, target: number) {
  return h.type === "avoid" ? value <= target : value >= target;
}

export function habitDay(h: Habit, date: string, today: string, log?: HabitLog | null): Day {
  if (date > today) return "future";
  if (!isHabitActiveOn(h, date)) return "rest";
  if (log?.partial) return date === today ? "progress" : "missed";
  return log?.status ?? (date === today ? "pending" : "missed");
}

// Legacy chains have no creation date. Their latest member sets the lower bound.
export function chainStart(habits: Habit[]) {
  return habits.reduce((start, h) => habitStart(h) > start ? habitStart(h) : start, "");
}

export function chainDay(habits: Habit[], logs: Logs, date: string, today: string): Day {
  if (date > today) return "future";
  if (date < chainStart(habits)) return "rest";
  const days = habits.map(h => habitDay(h, date, today, logs.get(h.id)?.get(date))).filter(d => d !== "rest");
  if (!days.length) return "rest";
  if (days.includes("missed")) return "missed";
  if (days.every(d => d === "done")) return "done";
  return days.some(d => d === "progress" || d === "done") ? "progress" : "pending";
}

export function rate30(today: string, evaluate: (date: string) => Day) {
  let done = 0, total = 0;
  for (let i = 0; i < 30; i++) {
    const status = evaluate(shiftDate(today, -i));
    if (status === "done") done++;
    if (status === "done" || status === "missed") total++;
  }
  return { done, total, pct: total ? Math.round(100 * done / total) : 0 };
}

export function habitRate30(h: Habit, logs: Logs, today: string) {
  let sum = 0, n = 0;
  const rate = rate30(today, date => {
    const log = logs.get(h.id)?.get(date);
    const status = habitDay(h, date, today, log);
    if (status !== "rest" && !h.counters?.length && log?.count != null) {
      sum += log.count;
      n++;
    }
    return status;
  });
  return { ...rate, avg: n ? sum / n : null };
}
