"use server";

import { z } from "zod";
import { session, refreshHabits } from "@/lib/mutations";
import { chainSchema, idSchema, profileName } from "@/lib/domain/validation";
import type { ActionResult } from "@/lib/result";

const schema = z.object({
  id: idSchema.nullable(), name: z.string().trim().min(1).max(100),
  time: chainSchema.shape.chain_time, disable: z.boolean(),
  steps: z.array(z.union([z.object({id:idSchema}), z.object({name:profileName})])).max(100),
});

export async function saveRoutine(input: z.input<typeof schema>): Promise<ActionResult> {
  const result = schema.safeParse(input);
  if (!result.success) return { error: "saveFail" };
  const { id, name, time, steps, disable } = result.data;
  const { db, user } = await session();
  if (!user) return { error: "auth" };
  const { data, error } = await db.rpc("save_routine", {
    p_id:id, p_name:name, p_time:time, p_steps:steps, p_disable:disable,
  });
  if (error || !data) return { error: "saveFail" };
  return refreshHabits();
}
