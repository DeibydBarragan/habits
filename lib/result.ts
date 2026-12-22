import type { Dictionary } from "@/lib/i18n/dictionaries";

export type ActionResult = { ok: true; error?: never } | { ok?: false; error: keyof Dictionary["errors"] };

export async function attempt(action: Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await action;
  } catch {
    return { error: "saveFail" };
  }
}
