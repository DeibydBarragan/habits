import { habitStart, shiftDate, weekdayIso, type Habit, type LogStatus } from "@/lib/types";
import { chainDay, chainStart, habitDay, type Day, type Logs } from "@/lib/domain/daily";

export type Streak = {
  current: number;
  best: number;
  freeze: boolean;
  todayPending: boolean;
  todayCovered: boolean;
  limitedSince?: string;
};

export function historyStart(today: string) {
  return shiftDate(today, -179);
}

function streakFrom(start: string, today: string, evaluate: (date: string) => Day): Streak {
  const cutoff = historyStart(today);
  let current = 0, best = 0, consecutive = 0;
  let freeze = false;
  for (let d = start > cutoff ? start : cutoff; d <= today; d = shiftDate(d, 1)) {
    const state = evaluate(d);
    if (state === "done") {
      current++;
      if (++consecutive >= 2) freeze = true;
      best = Math.max(best, current);
    } else if (state === "missed") {
      consecutive = 0;
      if (freeze) freeze = false;
      else current = 0;
    }
  }
  const state = evaluate(today);
  return {
    current, best, freeze,
    todayCovered: state === "done" || state === "missed",
    todayPending: state === "pending" || state === "progress",
    limitedSince: start < cutoff ? cutoff : undefined,
  };
}

export function computeHabitStreak(logs: Record<string, LogStatus>, days: number[], today: string) {
  return streakFrom(historyStart(today), today, date =>
    days.includes(weekdayIso(date)) ? logs[date] ?? (date === today ? "pending" : "missed") : "rest");
}

export function habitStreak(h: Habit, logs: Logs, today: string) {
  return streakFrom(habitStart(h), today, date => habitDay(h, date, today, logs.get(h.id)?.get(date)));
}

export function computeChainStreak(habits: Habit[], logs: Logs, today: string) {
  return streakFrom(chainStart(habits) || today, today, date => chainDay(habits, logs, date, today));
}
