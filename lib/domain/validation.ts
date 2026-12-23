import {planSchema} from "./plans";
import { z } from "zod";
import { habitStart, PALETTE_12, type Habit } from "@/lib/types";
import { counterKey } from "./logs";
import type { Database } from "@/lib/supabase/database.types";

export const idSchema = z.uuid();
export const profileName = z.string().trim().min(1).max(80);
export const passwordSchema = z.string().min(6);
export const emailSchema = z.string().trim().pipe(z.email());
const color = z.string().toUpperCase().pipe(z.enum(PALETTE_12));
const reference = z.union([idSchema, z.literal(""), z.null()]).transform(id => id || null);
const target = z.int().nonnegative("needTarget").max(2147483647);
const unit = z.string().trim().max(20).nullable();
const counter = z.object({
  id: counterKey, name: z.string().trim().min(1).max(60),
  target_count: target, unit: unit.optional(),
});
const counters = z.array(counter).refine(items => new Set(items.map(c => c.id)).size === items.length);
const type = z.enum(["build", "avoid"]);
const tracking = z.enum(["check", "count"]);
const days = z.array(z.int().min(1).max(7)).min(1).max(7)
  .refine(values => new Set(values).size === values.length);

export const chainSchema = z.object({
  chain_name: z.string().trim().max(80).nullable().transform(name => name || null),
  chain_time: z.union([z.enum(["morning", "afternoon", "night"]), z.iso.time({ precision: -1 })]).nullable(),
});

export const categorySchema = z.object({
  name: z.string().trim().min(1, "needName").max(40),
  icon: z.string().trim().min(1).max(30).default("other"),
  color: color.default("#64748B"),
});

const habitSchema = z.object({
  name: profileName,
  type, tracking_mode: tracking, color,
  category_id: reference, next_habit_id: reference,
  days_active: days, counters, unit, target_count: target.nullable(),
}).refine(h => h.tracking_mode === "check" || (h.counters.length
  ? h.counters.every(c => h.type === "avoid" || c.target_count > 0)
  : h.target_count !== null && (h.type === "avoid" || h.target_count > 0)), "needTarget");

export function parseHabit(form: FormData) {
  const mode = form.get("tracking_mode") ?? "check";
  const raw = form.get("counters");
  let items: unknown = [];
  if (mode === "count" && raw) {
    try { items = JSON.parse(String(raw)); } catch { items = null; }
  }
  const single = mode === "count" && Array.isArray(items) && !items.length;
  return habitSchema.safeParse({
    name: form.get("name"), type: form.get("type") ?? "build", tracking_mode: mode,
    category_id: form.get("category_id"), next_habit_id: form.get("next_habit_id"),
    color: form.get("color") ?? "#64748B",
    days_active: String(form.get("days_active") ?? "1,2,3,4,5,6,7").split(",").map(Number),
    counters: items, unit: single ? form.get("unit") || null : null,
    target_count: single && String(form.get("target_count") ?? "").trim() ? Number(form.get("target_count")) : null,
  });
}

// SQL text and JSONB columns need narrowing before they enter the domain.
const storedHabit = z.object({
  type, tracking_mode: tracking, counters: counters.nullish(), days_active: days,
  created_at: z.string().refine(value => Number.isFinite(Date.parse(value))),
});

export function decodeHabit(row: Database["public"]["Tables"]["habits"]["Row"], zone?: string): Habit {
  const parsed = storedHabit.parse(row);
  const habit = { ...row, ...parsed, counters: parsed.counters };
  return { ...habit, starts_on: habitStart(habit, zone) };
}

const period = z.object({ valid_from: z.iso.date(), valid_until: z.iso.date().nullable() });
export const modelSchema = z.object({
  zone: z.string().min(1),
  plans:z.array(planSchema.extend({habit_id:idSchema})).default([]),
  sessions:z.array(z.object({habit_id:idSchema,day:z.iso.date(),elapsed_ms:z.int().nonnegative()})).default([]),
  versions: z.array(z.object({
    habit_id: idSchema, valid_from: z.iso.date(), estimated: z.boolean(),
    type, days_active: days, tracking_mode: tracking, target_count: target.nullable(), unit, counters,
  })),
  chains: z.array(period.extend({
    pauses:z.array(z.object({starts_on:z.iso.date(),ends_on:z.iso.date()})).default([]),
    id: idSchema, source_head: idSchema.nullable(), name: z.string(),
    chain_time: z.string().nullable(), estimated: z.boolean(),
  })),
  steps: z.array(period.extend({ chain_id: idSchema, habit_id: idSchema, position: z.int().positive() })),
  pauses: z.array(z.object({ habit_id: idSchema, starts_on: z.iso.date(), ends_on: z.iso.date() })),
  resets: z.array(z.object({ habit_id: idSchema, reset_on: z.iso.date() })),
});
