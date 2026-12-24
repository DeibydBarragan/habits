import { expect, it } from "vitest";
import { calendar, preferences, recognition, suggestedHour, templateSteps } from "@/lib/personal";
import { shiftDate } from "@/lib/types";
import { a, b, daily, habit, group, log, today } from "./fixtures";

it("reutiliza por nombre en ambos idiomas, sin archivados ni evitación", () => {
  const choices = templateSteps(1, "en", [
    habit(a, { name: "  LÉER. " }),
    habit(b, { name: "Read", archived: true }),
    habit(b, { name: "Leer", type: "avoid" }),
  ]);
  expect(choices[1].matches.map((h) => h.id)).toEqual([a]);
  expect(choices[1].name).toBe("Read");
});
it("limita los destinos del perfil y deja avisos optativos apagados", () => {
  expect(preferences({ home: "//example.com" })).toMatchObject({
    home: "hoy",
    suggest: false,
    celebrate: false,
  });
});
it("respeta descansos, correcciones y reinicios", () => {
  const d = (n: number) => shiftDate(today, -n);
  const h = habit(a, { pauses: [{ starts_on: d(1), ends_on: d(1) }] });
  expect(recognition(h, group([log(a)]), today)).toBeNull();
  const logs = group([log(a), log(a, d(2)), log(a, d(3))]);
  expect(recognition(h, logs, today)).toBe("steady");
  expect(recognition({ ...h, resets: [today] }, logs, today)).toBeNull();
  logs.get(a)!.delete(d(2));
  expect(recognition(h, logs, today)).toBe("return");
  logs.get(a)!.delete(today);
  expect(recognition(h, logs, today)).toBeNull();
});
it("calendario de fechas activas con líneas UTF-8 seguras y sin instrucciones", () => {
  const h = habit(a, {
    name: "Leer, día; " + "📚".repeat(32) + "\nBEGIN:VEVENT",
    pauses: [{ starts_on: today, ends_on: today }],
    plan: { goals: [], instructions: "secreto", rest_seconds: 10, reminder: null },
  });
  const file = calendar([h, habit(b, { archived: true })], today);
  expect(file.match(/^BEGIN:VEVENT/gm)).toHaveLength(29);
  expect(file).not.toContain("secreto");
  expect(file).toContain("DTSTART;VALUE=DATE:20261223");
  expect(file.split("\r\n").every((l) => Buffer.byteLength(l) <= 75)).toBe(true);
  expect(file.replaceAll("\r\n ", "")).toContain("Leer\\, día\\;");
});
it("requiere siete días distintos, respeta silencio y descarta correcciones tardías", () => {
  const r = { zone: "America/Bogota", days: daily, time: "10:00", quietStart: "22:00", quietEnd: "07:00" };
  const rows = Array.from({ length: 7 }, (_, i) => {
    const date = shiftDate(today, -i);
    return { date, updated_at: date + "T13:15:00Z" };
  });
  expect(suggestedHour(habit(a), r, rows)).toEqual({ time: "08:00", count: 7, total: 7 });
  expect(suggestedHour(habit(a), { ...r, quietEnd: "09:00" }, rows)).toBeNull();
  expect(suggestedHour(habit(a), r, [...rows.slice(1), rows[1]])).toBeNull();
  rows[1].updated_at = rows[0].updated_at;
  expect(suggestedHour(habit(a), r, rows)).toBeNull();
});
