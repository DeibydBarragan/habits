import { habitStart, shiftDate, weekdayIso, type HabitChain, type Habit, type LogStatus } from "@/lib/types";
import { chainDay, chainStart, outcome, type Day, type Logs } from "@/lib/domain/daily";

import { goalAt } from "./domain/plans";
export type Streak = {
  unit?: "day" | "week" | "month";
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

export function streakUsage(
  start: string,
  end: string,
  evaluate: (date: string) => Day,
  resets: string[],
  from: string,
) {
  let used = 0,
    count = 0,
    total = 0,
    run = 0;
  streakFrom(start, end, evaluate, resets, (date, state, protectedDay) => {
    if (date < from) return;
    if (resets.includes(date)) run = 0;
    if (protectedDay) used++;
    if (state === "done") {
      if (!run) count++;
      total++;
      run++;
    }
    if (state === "missed" && !protectedDay) run = 0;
  });
  return { used, mean: count ? total / count : null };
}

function streakFrom(
  start: string,
  today: string,
  evaluate: (date: string) => Day,
  resets: string[] = [],
  observe?: (date: string, state: Day, used: boolean) => void,
): Streak {
  const reset = resets
    .filter((d) => d > start && d <= today)
    .sort()
    .at(-1);
  if (reset && !observe) {
    const all = streakFrom(start, today, evaluate);
    return { ...streakFrom(reset, today, evaluate), best: all.best };
  }
  let current = 0,
    best = 0,
    consecutive = 0;
  let freeze = false;
  for (let d = start; d <= today; d = shiftDate(d, 1)) {
    if (observe && resets.includes(d)) {
      current = consecutive = 0;
      freeze = false;
    }
    const state = evaluate(d);
    observe?.(d, state, state === "missed" && freeze);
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
    current,
    best,
    freeze,
    todayCovered: state === "done" || state === "missed",
    todayPending: state === "pending" || state === "progress",
  };
}

export function computeHabitStreak(logs: Record<string, LogStatus>, days: number[], today: string) {
  return streakFrom(Object.keys(logs).sort()[0] ?? today, today, (date) =>
    days.includes(weekdayIso(date)) ? (logs[date] ?? (date === today ? "pending" : "missed")) : "rest",
  );
}

export function habitStreak(h: Habit, logs: Logs, today: string, end = today) {
  const goal = goalAt(h, end);
  const start = goal && goal.from > habitStart(h) ? goal.from : habitStart(h);
  const result = streakFrom(start, end, (date) => outcome(h, logs, date, today), h.resets);
  return goal ? { ...result, unit: goal.unit } : result;
}

export function computeChainStreak(
  habits: Habit[],
  logs: Logs,
  today: string,
  chain?: HabitChain,
  end = today,
) {
  return streakFrom(
    chain?.routine?.valid_from ?? (chainStart(habits) || today),
    end,
    (date) => chainDay(habits, logs, date, today, chain),
    habits.flatMap((h) => h.resets ?? []),
  );
}
