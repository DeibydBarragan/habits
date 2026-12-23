import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n/server";
import { getHabitsData, getUserAndProfile } from "@/lib/queries";
import { ReadBoundary } from "@/components/read-boundary";
import { AppShell } from "@/components/app-shell";
import { ReportsClient } from "@/components/reports-client";
import { FadeIn } from "@/components/animated";

export default async function InformesPage({ searchParams }: PageProps<'/informes'>) {
  const { lang, t } = await getDictionary();
  const { supabase, user, profile, profileFailed } = await getUserAndProfile();
  if (!user) redirect("/login");
  const query = await searchParams;
  const agenda = profileFailed ? null : await getHabitsData(supabase, user.id, {report:query}).catch(() => null);
  if (!agenda) return <ReadBoundary key={user.id} lang={lang} />;
  const { habits, categories, byHabit, today, timeZone } = agenda;
  return (
    <ReadBoundary key={user.id} lang={lang}>
      <AppShell owner={user.id} lang={lang} name={profile?.name}>
        <FadeIn>
          <h1 className="text-2xl font-semibold tracking-tight text-balance">{t.reports.title}</h1>
          <p className="mt-1 text-sm text-muted">{t.reports.subtitle}</p>
        </FadeIn>
        <ReportsClient scoped query={query} habits={habits} categories={categories} key={user.id+JSON.stringify(query)} timeZone={timeZone} routines={agenda.routines} logsByHabit={byHabit} today={today} />
      </AppShell>
    </ReadBoundary>
  );
}
