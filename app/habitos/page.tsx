import {preferences,recognition} from "@/lib/personal";
import { buildHabitChains, computeChainStats } from "@/lib/chains";
import { habitStreak } from "@/lib/streak";
import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n/server";
import { getHabitsData, getUserAndProfile } from "@/lib/queries";
import { ReadBoundary } from "@/components/read-boundary";
import { AppShell } from "@/components/app-shell";
import { HabitsClient } from "@/components/habits-client";

export default async function HabitosPage({searchParams}: {searchParams: Promise<{nuevo?:string;rutina?:string}>}) {
  const { lang } = await getDictionary();
  const { supabase, user, profile, profileFailed } = await getUserAndProfile();
  if (!user) redirect("/login");
  const agenda = profileFailed ? null : await getHabitsData(supabase, user.id).catch(() => null);
  if (!agenda) return <ReadBoundary key={user.id} lang={lang} />;
  const { habits, categories, byHabit, today, timeZone } = agenda;

  const prefs=preferences(profile?.preferences);
  const awards=prefs.celebrate?Object.fromEntries(habits.map(h=>[h.id,recognition(h,byHabit,today)])):{};
  const stats = Object.fromEntries(buildHabitChains(habits,agenda.routines,today).map(chain=>[chain.id,computeChainStats(chain,byHabit,today)]));
  const streaks = Object.fromEntries(habits.map(h => [h.id, habitStreak(h, byHabit, today)]));
  return (
    <ReadBoundary key={user.id} lang={lang}>
      <AppShell owner={user.id} lang={lang} name={profile?.name}>
        <HabitsClient prefs={prefs} awards={awards} createRoutine={(await searchParams).rutina==="1"} archived={agenda.archived} create={(await searchParams).nuevo==="1"} key={user.id} timeZone={timeZone} routines={agenda.routines} habits={habits} categories={categories} streaks={streaks} chainStats={stats} today={today} />
      </AppShell>
    </ReadBoundary>
  );
}
