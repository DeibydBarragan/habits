import { z } from "zod";
import { isHabitActiveOn, shiftDate, weekdayIso, toLocalISODate, type Habit } from "./types";
import { outcome, type Logs } from "./domain/daily";
import { type Reminder } from "./domain/plans";
export const preferencesSchema = z.object({
  home: z.enum(["hoy", "habitos", "informes", "ajustes"]).default("hoy"),
  singlesFirst: z.boolean().default(false),
  shortcuts: z.boolean().default(false),
  celebrate: z.boolean().default(false),
  suggest: z.boolean().default(false),
  templates: z.boolean().default(true),
});
export type Preferences = z.infer<typeof preferencesSchema>;
export function preferences(input: unknown) {
  const parsed = preferencesSchema.safeParse(input);
  return parsed.success ? parsed.data : preferencesSchema.parse({});
}
export const templates = [
  [
    ["Estudio", "Study"],
    ["Preparar el escritorio", "Prepare desk"],
    ["Estudiar", "Study"],
    ["Repasar apuntes", "Review notes"],
  ],
  [
    ["Lectura", "Reading"],
    ["Elegir un libro", "Choose a book"],
    ["Leer", "Read"],
    ["Anotar una idea", "Write down an idea"],
  ],
  [
    ["Ejercicio", "Exercise"],
    ["Calentar", "Warm up"],
    ["Caminar", "Walk"],
    ["Estirar", "Stretch"],
  ],
  [
    ["Organización", "Organization"],
    ["Revisar pendientes", "Review tasks"],
    ["Ordenar el espacio", "Tidy up"],
    ["Planificar mañana", "Plan tomorrow"],
  ],
] as const;
export function normalized(name: string) {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
export function templateSteps(index: number, lang: "es" | "en", habits: Habit[]) {
  return templates[index].slice(1).map((names) => {
    const matches = habits.filter(
      (h) => !h.archived && h.type === "build" && names.some((n) => normalized(n) === normalized(h.name)),
    );
    return { name: names[lang === "es" ? 0 : 1], matches };
  });
}
export function recognition(h: Habit, logs: Logs, today: string) {
  if (!isHabitActiveOn(h, today) || outcome(h, logs, today, today) !== "done") return null;
  if (h.tracking_mode === "count") return "goal";
  const floor = h.resets
    ?.filter((d) => d <= today)
    .sort()
    .at(-1);
  let streak = 1;
  for (let i = 1; i < 30; i++) {
    const day = shiftDate(today, -i);
    if (floor && day < floor) break;
    const status = outcome(h, logs, day, today);
    if (status === "rest") continue;
    if (status === "missed" && streak === 1) {
      for (let j = i + 1; j < 30; j++) {
        const prior = shiftDate(today, -j);
        if (floor && prior < floor) break;
        if (outcome(h, logs, prior, today) === "done") return "return";
      }
      return null;
    }
    if (status !== "done") break;
    if (++streak === 3) return "steady";
  }
  return null;
}
export function suggestedHour(h: Habit, r: Reminder, rows: { date: string; updated_at: string | null }[]) {
  const hours = new Map<string, number>();
  const seen = new Set<string>();
  for (const row of rows) {
    if (
      !row.updated_at ||
      seen.has(row.date) ||
      !isHabitActiveOn(h, row.date) ||
      !r.days.includes(weekdayIso(row.date))
    )
      continue;
    const instant = new Date(row.updated_at);
    if (!Number.isFinite(instant.valueOf()) || toLocalISODate(instant, r.zone) !== row.date) continue;
    const hour =
      new Intl.DateTimeFormat("en-GB", { timeZone: r.zone, hourCycle: "h23", hour: "2-digit" }).format(
        instant,
      ) + ":00";
    seen.add(row.date);
    hours.set(hour, (hours.get(hour) ?? 0) + 1);
  }
  const best = [...hours].sort((a, b) => b[1] - a[1])[0];
  if (!best || seen.size < 7 || best[1] / seen.size < 0.6) return null;
  const [time, count] = best;
  const quiet =
    r.quietStart <= r.quietEnd
      ? time >= r.quietStart && time < r.quietEnd
      : time >= r.quietStart || time < r.quietEnd;
  if (quiet || time === r.time) return null;
  return { time, count, total: seen.size };
}
function fold(line: string) {
  const enc = new TextEncoder();
  let bytes = 0,
    out = "";
  for (const char of line) {
    const n = enc.encode(char).length;
    if (bytes + n > 75) {
      out += "\r\n ";
      bytes = 1;
    }
    bytes += n;
    out += char;
  }
  return out;
}
export function calendar(habits: Habit[], start: string, now = new Date()) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Habits//Agenda//ES", "CALSCALE:GREGORIAN"];
  const stamp = now.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  for (let n = 0; n < 30; n++) {
    const day = shiftDate(start, n),
      date = day.replaceAll("-", "");
    for (const h of habits) {
      if (h.archived || !isHabitActiveOn(h, day)) continue;
      const name = h.name.replace(/[\\;,]/g, (c) => "\\" + c).replace(/[\r\n]+/g, "\\n");
      lines.push(
        "BEGIN:VEVENT",
        "UID:" + h.id + "-" + date + "@habits",
        "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + date,
        "DTEND;VALUE=DATE:" + shiftDate(day, 1).replaceAll("-", ""),
        "SUMMARY:" + name,
        "CLASS:PRIVATE",
        "TRANSP:TRANSPARENT",
        "END:VEVENT",
      );
    }
  }
  return [...lines, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
