import { expect, it } from "vitest";
import { minuteOfDay, moveVisible } from "@/lib/routine-order";

it("R17 · los pasos ocultos conservan su lugar", () => {
  expect(moveVisible(["a","x","b"], ["a","b"], "b","a")).toEqual(["b","x","a"]);
});
it("R19 · cualquier momento agrupa horarios vacíos al final", () => {
  expect(minuteOfDay(null)).toBe(minuteOfDay("anytime"));
  expect(["night","08:30","morning","13:00","afternoon","anytime"].sort((a,b) => minuteOfDay(a)-minuteOfDay(b)))
    .toEqual(["morning","08:30","afternoon","13:00","night","anytime"]);
});
