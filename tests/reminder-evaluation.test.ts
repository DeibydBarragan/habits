import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { evaluate, pilotMetrics, predict, report, synthetic } from "../experiments/reminder-evaluation";

it("no utiliza el resultado del día ni fechas posteriores", () => {
  const rows = synthetic("Semanal"),
    date = rows[40].date;
  const changed = rows.map((d) => (d.date >= date ? { ...d, hour: 20 } : d));
  expect(predict(changed, date)).toEqual(predict(rows.slice(0, 40), date));
});
it("conserva el horario ante escasez y durante el silencio nocturno", () => {
  const sparse = synthetic("Escaso");
  for (const rows of [sparse, synthetic("Estable").map((d) => ({ ...d, hour: 23 }))]) {
    for (const score of evaluate(rows, 0, 84).values()) expect(score.offers).toBe(0);
  }
});
it("mide estabilidad y separa las ausencias del acierto horario", () => {
  const scores = evaluate(synthetic("Estable"), 28, 84);
  for (const m of ["Fase 9", "Día semanal", "Ponderado"] as const) {
    const s = scores.get(m)!;
    expect(s.hits).toBe(s.observed);
    expect(s.observed).toBeLessThan(s.days);
    expect(s.offers).toBe(56);
    expect(s.switches).toBe(0);
  }
});
it("no confunde ausencia de seguimiento con rechazo", () => {
  expect(pilotMetrics([])).toEqual({ acceptance: null, subsequentCompletion: null, dismissal: null });
  expect(
    pilotMetrics([
      { accepted: true, completedNext: true, dismissed: false },
      { accepted: false, completedNext: false, dismissed: null },
      { accepted: null, completedNext: null, dismissed: true },
    ]),
  ).toEqual({
    acceptance: 0.5,
    subsequentCompletion: 1,
    dismissal: 0.5,
  });
});
it("reproduce la comparación temporal", () => {
  const table = report();
  expect(table.split("\n")).toHaveLength(12);
  expect(readFileSync("docs/RESULTADOS_FASE_10.md", "utf8").replaceAll("\r\n", "\n")).toContain(table);
  console.log(table);
});
