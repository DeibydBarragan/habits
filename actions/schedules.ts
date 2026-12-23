"use server";
import { z } from "zod";
import { goalSchema, reminderSchema } from "@/lib/domain/plans";
import { session, refreshHabits } from "@/lib/mutations";

const schema = z
  .object({
    id: z.uuid(),
    chain: z.boolean(),
    from: z.iso.date().nullable(),
    to: z.iso.date().nullable(),
    goal: goalSchema.nullable(),
    instructions: z.string().trim().max(500),
    rest: z.int().min(0).max(3600),
    reminder: reminderSchema.nullable(),
  })
  .refine((v) => (v.from && v.to ? v.from <= v.to : !v.chain && !v.from && !v.to));
export async function saveSchedule(input: z.input<typeof schema>) {
  const result = schema.safeParse(input);
  if (!result.success) return false;
  const { db, user } = await session();
  if (!user) return false;
  const { id, chain, ...settings } = result.data;
  const { data, error } = await db.rpc("configure_activity", { p_id: id, p_chain: chain, p_data: settings });
  if (error || !data) return false;
  refreshHabits();
  return true;
}

const subscription = z.object({
  endpoint: z
    .string()
    .max(2048)
    .regex(/^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)\//),
  keys: z.object({ auth: z.string().min(1).max(256), p256dh: z.string().min(1).max(256) }),
});
export async function registerDevice(id: string, value: PushSubscriptionJSON | null) {
  const parsed = subscription.nullable().safeParse(value);
  if (!parsed.success || !z.uuid().safeParse(id).success) return false;
  const { db, user } = await session();
  if (!user) return false;
  const { data, error } = await db.rpc("set_push_device", { p_device: id, p_subscription: parsed.data });
  return !error && !!data;
}
export async function deferDevice(id: string, habit: string, skip: boolean) {
  if (!z.tuple([z.uuid(), z.uuid(), z.boolean()]).safeParse([id, habit, skip]).success) return false;
  const { db, user } = await session();
  if (!user) return false;
  const { data, error } = await db.rpc("defer_push", { p_device: id, p_habit: habit, p_skip: skip });
  return !error && !!data;
}
export async function finishSession(id: string, habit: string, day: string, ms: number) {
  if (
    !z
      .tuple([z.uuid(), z.uuid(), z.iso.date(), z.int().min(0).max(31536000000)])
      .safeParse([id, habit, day, ms]).success
  )
    return false;
  const { db, user } = await session();
  if (!user) return false;
  const { data, error } = await db.rpc("finish_session", { p_id: id, p_habit: habit, p_day: day, p_ms: ms });
  if (error || !data) return false;
  refreshHabits();
  return true;
}
