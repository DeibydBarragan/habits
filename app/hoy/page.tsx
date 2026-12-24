import {preferences} from "@/lib/personal";
import {Note} from "@/components/personal-tools";
import { isISODate } from "@/lib/types";
import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n/server";
import { getHabitsData, getUserAndProfile } from "@/lib/queries";
import { ReadBoundary } from "@/components/read-boundary";
import { AppShell } from "@/components/app-shell";
import { TodayRunner } from "@/components/today-runner";
import { FadeIn } from "@/components/animated";

export default async function HoyPage({ searchParams }: { searchParams?: Promise<{ abrir?: string; fecha?: string }> }) {
  const { lang, t } = await getDictionary();
  const { supabase, user, profile, profileFailed } = await getUserAndProfile();
  if (!user) redirect("/login");
  const sp = await searchParams;
  const agenda = profileFailed ? null : await getHabitsData(supabase, user.id, {day:sp?.fecha ?? ""}).catch(() => null);
  if (!agenda) return <ReadBoundary key={user.id} lang={lang} />;
  const { habits, categories, byHabit, today, timeZone } = agenda;
  const initialDate = isISODate(sp?.fecha) && sp.fecha <= today ? sp.fecha : today;

  return (
    <ReadBoundary key={user.id} lang={lang}>
      <AppShell owner={user.id}
        lang={lang}
        name={profile?.name}
        className="max-w-xl md:max-w-4xl lg:max-w-6xl xl:max-w-7xl 2xl:max-w-[1536px]"
      >
        <FadeIn delay={0.05}>
          {habits.length === 0 ? (
            <div className="rounded-2xl border border-border bg-surface p-8 text-center">
              <p className="text-4xl" aria-hidden>○</p>
              <p className="mt-2 font-medium">{t.today.emptyTitle}</p>
              <p className="mt-1 text-sm text-muted">{t.today.emptySub}</p>
              <a className="mt-4 inline-block font-semibold text-accent" href="/habitos?nuevo=1">+ {t.habit.new}</a>
            </div>
          ) : (
            <TodayRunner
              key={user.id+initialDate}
              prefs={preferences(profile?.preferences)} scoped timeZone={timeZone} routines={agenda.routines}
              allHabits={habits}
              categories={categories}
              logsByHabit={byHabit}
              today={today}
              initialDate={initialDate}
              startId={habits.some(h => h.id === sp?.abrir) ? sp?.abrir : null}
            />
          )}
          <Note key={user.id+initialDate} owner={user.id} day={initialDate}/>
        </FadeIn>
      </AppShell>
    </ReadBoundary>
  );
}
