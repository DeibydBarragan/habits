import { z } from "zod";
import { changeLog } from "@/actions/logs";
import { commandSchema, writeSchema } from "@/lib/domain/logs";
import { session } from "@/lib/mutations";
import { readLogs } from "@/lib/queries";

const operation = z.object({
  owner: z.uuid(),
  habit: z.uuid(),
  date: z.iso.date(),
  command: commandSchema,
  write: writeSchema,
});
const reply = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
export async function POST(request: Request) {
  if (
    request.headers.get("content-type") !== "application/json" ||
    request.headers.get("sec-fetch-site") !== "same-origin"
  )
    return reply({ error: "origin" }, 403);
  const op = operation.safeParse(await request.json().catch(() => null));
  if (!op.success) return reply({ error: "invalid" }, 400);
  const { habit, date, command, write, owner } = op.data;
  const { db, user } = await session();
  if (!user || user.id !== owner) return reply({ error: "auth" }, 401);
  const result = await changeLog(habit, date, command, write, owner);
  if ("error" in result && result.error === "conflict") {
    const rows = await readLogs(db, owner, date, date, "versioned");
    return reply({ error: "conflict", remote: rows.find((r) => r.habit_id === habit) ?? null }, 409);
  }
  if ("error" in result) return reply(result, result.error === "auth" ? 401 : 422);
  return reply(result);
}
