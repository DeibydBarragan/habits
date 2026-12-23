import { type HabitChain, type Routine, inPeriod, habitAt, habitStart, isHabitActiveOn, shiftDate, type Habit, type HabitLog } from "@/lib/types";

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

export function membersAt(routine: Routine, members: Map<string, Habit>, date: string) {
  if (!inPeriod(routine, date)) return [];
  return routine.steps.filter(step => inPeriod(step, date)).sort((a, b) => a.position - b.position)
    .flatMap(step => members.get(step.habit_id) ?? []);
}

export function chainDay(habits: Habit[], logs: Logs, date: string, today: string, chain?: HabitChain): Day {
  if (date > today) return "future";
  if (chain?.routine && chain.members) habits = membersAt(chain.routine, chain.members, date);
  else if (date < chainStart(habits)) return "rest";
  const days = habits.map(h => habitDay(h, date, today, logs.get(h.id)?.get(date))).filter(d => d !== "rest");
  if (!days.length) return "rest";
  if (days.includes("missed")) return "missed";
  if (days.every(d => d === "done")) return "done";
  return days.some(d => d === "progress" || d === "done") ? "progress" : "pending";
}

export function rate30(today: string, evaluate: (date: string) => Day, start = shiftDate(today,-29)) {
  let done = 0, total = 0;
  for (let d = start; d <= today; d = shiftDate(d,1)) {
    const status = evaluate(d);
    if (status === "done") done++;
    if (status === "done" || status === "missed") total++;
  }
  return { done, total, pct: total ? Math.round(100 * done / total) : 0 };
}

export function habitRate30(h: Habit, logs: Logs, today: string, period?: {start:string; end:string}) {
  let sum = 0, n = 0;
  const rate = rate30(period?.end ?? today, date => {
    const log = logs.get(h.id)?.get(date);
    const status = habitDay(h, date, today, log);
    const dated = habitAt(h, date);
    if (status !== "rest" && dated.tracking_mode === "count" && dated.unit === h.unit && !dated.counters?.length && log?.count != null) {
      sum += log.count;
      n++;
    }
    return status;
  }, period?.start);
  return { ...rate, avg: n ? sum / n : null };
}
