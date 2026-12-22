import { habitStart, shiftDate, weekdayIso, type HabitChain, type Habit, type LogStatus } from "@/lib/types";
import { chainDay, chainStart, habitDay, type Day, type Logs } from "@/lib/domain/daily";

export type Streak = {
  current: number;
  best: number;
  freeze: boolean;
  todayPending: boolean;
  todayCovered: boolean;
};

// Only detailed measurements are lazy. Streaks always use the entire timeline.
export function detailStart(today: string) {
  const [year, month] = today.split("-").map(Number);
  return new Date(Date.UTC(year, month - 6, 1)).toISOString().slice(0, 10);
}

function streakFrom(start: string, today: string, evaluate: (date: string) => Day, resets: string[] = []): Streak {
  const reset = resets.filter(d => d > start && d <= today).sort().at(-1);
  if (reset) {
    const all = streakFrom(start, today, evaluate);
    return { ...streakFrom(reset, today, evaluate), best: all.best };
  }
  let current = 0, best = 0, consecutive = 0;
  let freeze = false;
  for (let d = start; d <= today; d = shiftDate(d, 1)) {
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
  };
}

export function computeHabitStreak(logs: Record<string, LogStatus>, days: number[], today: string) {
  return streakFrom(Object.keys(logs).sort()[0] ?? today, today, date =>
    days.includes(weekdayIso(date)) ? logs[date] ?? (date === today ? "pending" : "missed") : "rest");
}

export function habitStreak(h: Habit, logs: Logs, today: string) {
  return streakFrom(habitStart(h), today, date => habitDay(h, date, today, logs.get(h.id)?.get(date)), h.resets);
}

export function computeChainStreak(habits: Habit[], logs: Logs, today: string, chain?: HabitChain) {
  return streakFrom(chain?.routine?.valid_from ?? (chainStart(habits) || today), today,
    date => chainDay(habits, logs, date, today, chain), habits.flatMap(h => h.resets ?? []));
}
