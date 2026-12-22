import type { Habit, HabitLog } from "@/lib/types";

export const today = "2026-12-22";
export const daily = [1, 2, 3, 4, 5, 6, 7];
export const owner = "10000000-1111-4111-8111-111111111111";
export const a = "20000000-1111-4111-8111-111111111111";
export const b = "30000000-1111-4111-8111-111111111111";

export function habit(id: string, values: Partial<Habit> = {}): Habit {
  return {
    id, name: id === a ? "Leer" : "Estudiar", type: "build", user_id: owner,
    days_active: daily, category_id: null, color: "#2563EB", archived: false,
    tracking_mode: "check", unit: null, target_count: null, next_habit_id: null,
    created_at: "2026-01-01T12:00:00Z", ...values,
  };
}

export function log(id: string, date = today, values: Partial<HabitLog> = {}): HabitLog {
  return { id: id + date, user_id: owner, habit_id: id, date, status: "done", count: null, ...values };
}

export function group(rows: HabitLog[]) {
  const map = new Map<string, Map<string, HabitLog>>();
  for (const row of rows) {
    if (!map.has(row.habit_id)) map.set(row.habit_id, new Map());
    map.get(row.habit_id)!.set(row.date, row);
  }
  return map;
}
