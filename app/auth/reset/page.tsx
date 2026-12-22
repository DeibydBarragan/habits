import { redirect } from "next/navigation";
import { getDictionary } from "@/lib/i18n/server";
import { session } from "@/lib/mutations";
import { LanguageProvider } from "@/components/language";
import { PasswordForm } from "@/components/settings-client";

export default async function ResetPage() {
  const { user } = await session();
  if (!user) redirect("/login?mode=recovery&error=expired");
  const { lang, t } = await getDictionary();
  return (
    <LanguageProvider lang={lang}>
      <main className="mx-auto max-w-sm px-5 py-16">
        <h1 className="mb-6 text-2xl font-semibold">{t.access.reset}</h1>
        <PasswordForm hasPassword recovery />
      </main>
    </LanguageProvider>
  );
}
