import { habitStreak } from "@/lib/streak";
import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n/server";
import { getHabitsData, getUserAndProfile } from "@/lib/queries";
import { AppShell } from "@/components/app-shell";
import { HabitsClient } from "@/components/habits-client";

export default async function HabitosPage() {
  const { lang } = await getDictionary();
  const { supabase, user, profile } = await getUserAndProfile();
  if (!user) redirect("/login");
  const { habits, categories, byHabit, today, timeZone } = await getHabitsData(supabase, user.id);

  const streaks = Object.fromEntries(habits.map(h => [h.id, habitStreak(h, byHabit, today)]));
  return (
    <AppShell lang={lang} name={profile?.name}>
      <HabitsClient key={user.id} timeZone={timeZone} habits={habits} categories={categories} streaks={streaks} logsByHabit={byHabit} today={today} />
    </AppShell>
  );
}
