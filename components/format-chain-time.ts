import type { Dictionary } from "@/lib/i18n/dictionaries";

export function formatChainTime(timeVal: string | null | undefined, t: Dictionary) {
  if (!timeVal) return null;
  if (timeVal === "morning") return `🌅 ${t.views.morning}`;
  if (timeVal === "afternoon") return `☀️ ${t.views.afternoon}`;
  if (timeVal === "night") return `🌙 ${t.views.night}`;
  if (timeVal === "anytime") return t.views.anytime;
  return `⏰ ${timeVal}`;
}
