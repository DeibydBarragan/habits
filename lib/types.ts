import type {Plan,Pause} from "./domain/plans";
export const PALETTE_12 = [
  "#F97316",
  "#2563EB",
  "#9333EA",
  "#16A34A",
  "#DB2777",
  "#0891B2",
  "#65A30D",
  "#64748B",
  "#EF4444",
  "#EAB308",
  "#0D9488",
  "#4F46E5",
] as const;

export type HabitType = "build" | "avoid";
export type TrackingMode = "check" | "count";
export type LogStatus = "done" | "missed";

export type HabitCounter = {
  id: string;
  name: string;
  target_count: number;
  unit?: string | null;
};

export type HabitCategory = {
  id: string;
  user_id: string;
  name: string;
  icon: string;
  color: string;
};

export type HabitVersion = {
  valid_from: string;
  estimated: boolean;
  type: HabitType;
  days_active: number[];
  tracking_mode: TrackingMode;
  target_count: number | null;
  unit: string | null;
  counters: HabitCounter[];
};

type Period = { valid_from: string; valid_until: string | null };
export type Routine = Period & {
  id: string;
  pauses?:Pause[];
  source_head: string | null;
  name: string;
  chain_time: string | null;
  estimated: boolean;
  archivedMembers?: Habit[];
  steps: (Period & { habit_id: string; position: number })[];
};

export function inPeriod(period: Period, date: string) {
  return date >= period.valid_from && (!period.valid_until || date < period.valid_until);
}

export type Habit = {
  id: string;
  user_id: string;
  name: string;
  type: HabitType;
  category_id: string | null;
  color: string;
  days_active: number[];
  next_habit_id: string | null;
  tracking_mode: TrackingMode;
  target_count: number | null;
  unit: string | null;
  counters?: HabitCounter[] | null;
  chain_name?: string | null;
  chain_time?: string | null;
  archived: boolean;
  created_at: string;
  /** Calendar date in the user's time zone, supplied by the server. */
  starts_on?: string;
  increment_by?: number;
  versions?: HabitVersion[];
  pauses?: { starts_on: string; ends_on: string }[];
  resets?: string[];
  plan?: Plan;
  sessions?: {day:string;elapsed_ms:number}[];
};

export type HabitChain = {
  id: string;
  headId: string;
  routine?: Routine;
  members?: Map<string, Habit>;
  name: string;
  time?: string | null;
  habits: Habit[];
};

export type HabitLog = {
  revision?: string;
  id: string;
  user_id: string;
  habit_id: string;
  date: string; // YYYY-MM-DD local
  status: LogStatus;
  partial?: boolean;
  count: number | null;
  counts?: Record<string, number> | null;
};

/** 1=lun … 7=dom (ISO). Pure calendar calculation independent of timezone. */
export function weekdayIso(dateISO: string): number {
  const [y, m, d] = dateISO.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const js = date.getUTCDay(); // 0=dom
  return js === 0 ? 7 : js;
}

export function toLocalISODate(d: Date = new Date(), timeZone?: string): string {
  if (timeZone) {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(d);
    } catch {
      // Fallback if invalid timezone string provided
    }
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Versions arrive newest first. The next valid_from closes the preceding period.
export function habitAt(habit: Habit, date: string): Habit {
  const version = habit.versions?.find(v => v.valid_from <= date);
  return version ? { ...habit, ...version } : habit;
}

export function isHabitActiveOn(habit: Habit, dateISO: string): boolean {
  return isISODate(dateISO) && dateISO >= habitStart(habit) &&
    !habit.pauses?.some(p => dateISO >= p.starts_on && dateISO <= p.ends_on) &&
    habitAt(habit, dateISO).days_active.includes(weekdayIso(dateISO));
}

export function isISODate(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) && shiftDate(value, 0) === value;
}

export function habitStart(habit: Habit, timeZone?: string): string {
  return habit.starts_on ?? toLocalISODate(new Date(habit.created_at), timeZone);
}

export function canEditDay(habit: Habit, date: string, today: string): boolean {
  return !habit.archived && date <= today && isHabitActiveOn(habit, date);
}

export function monthBounds(month: string) {
  const start = month + "-01";
  if (!isISODate(start)) throw new Error("Invalid month");
  const last = shiftDate(start, 31);
  return { start, end: shiftDate(last.slice(0, 7) + "-01", -1) };
}

/** Adds or subtracts days from a YYYY-MM-DD string, pure calendar arithmetic. */
export function shiftDate(dateISO: string, days: number): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  const newY = date.getUTCFullYear();
  const newM = String(date.getUTCMonth() + 1).padStart(2, "0");
  const newD = String(date.getUTCDate()).padStart(2, "0");
  return `${newY}-${newM}-${newD}`;
}

