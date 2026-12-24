import {preferences} from "@/lib/personal";
import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n/server";
import { getUserAndProfile } from "@/lib/queries";
import { ReadBoundary } from "@/components/read-boundary";
import { AppShell } from "@/components/app-shell";
import { SettingsClient } from "@/components/settings-client";
import { FadeIn } from "@/components/animated";

export default async function AjustesPage() {
  const { lang, t } = await getDictionary();
  const { supabase, user, profile, profileFailed } = await getUserAndProfile();
  if (!user) redirect("/login");
  if (profileFailed) return <ReadBoundary key={user.id} lang={lang} />;
  const canReset = process.env.HABITS_PHASE3 === "1" && (await supabase.rpc("journal_enabled")).data === true;
  const providers = (user.app_metadata?.providers as string[] | undefined) ?? [];
  const hasPassword = providers.includes("email");
  return (
    <ReadBoundary key={user.id} lang={lang}>
      <AppShell owner={user.id} lang={lang} name={profile?.name}>
        <FadeIn>
          <h1 className="text-2xl font-semibold tracking-tight text-balance">{t.settings.title}</h1>
          <p className="mt-1 text-sm text-muted">{t.settings.subtitle}</p>
        </FadeIn>
        <SettingsClient prefs={preferences(profile?.preferences)} owner={user.id} canReset={canReset} name={profile?.name ?? null} email={user.email ?? null} hasPassword={hasPassword} />
      </AppShell>
    </ReadBoundary>
  );
}
