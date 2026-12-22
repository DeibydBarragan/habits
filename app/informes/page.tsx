import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n/server";
import { getHabitsData, getUserAndProfile } from "@/lib/queries";
import { AppShell } from "@/components/app-shell";
import { ReportsClient } from "@/components/reports-client";
import { FadeIn } from "@/components/animated";

export default async function InformesPage() {
  const { lang, t } = await getDictionary();
  const { supabase, user, profile } = await getUserAndProfile();
  if (!user) redirect("/login");
  const { habits, categories, byHabit, today, timeZone } = await getHabitsData(supabase, user.id);
  return (
    <AppShell lang={lang} name={profile?.name}>
      <FadeIn>
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{t.reports.title}</h1>
        <p className="mt-1 text-sm text-muted">{t.reports.subtitle}</p>
      </FadeIn>
      <ReportsClient habits={habits} categories={categories} key={user.id} timeZone={timeZone} logsByHabit={byHabit} today={today} />
    </AppShell>
  );
}
