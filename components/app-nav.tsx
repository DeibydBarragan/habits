"use client";

import { usePathname, useRouter } from "next/navigation";
import { account, activate, active, flush } from "@/lib/offline";
import { useEffect, useTransition } from "react";
import { signOut } from "@/actions/auth";
import { attempt } from "@/lib/result";
import { Button, Tabs, toast } from "@heroui/react";
import { LanguageToggle, useLang } from "@/components/language";
import { ThemeToggle } from "@/components/theme-toggle";

export function AppNav({
  owner,
  name,
  containerClass = "max-w-xl md:max-w-4xl lg:max-w-6xl xl:max-w-7xl 2xl:max-w-[1536px]",
}: {
  owner: string;
  name?: string | null;
  containerClass?: string;
}) {
  const { t, lang } = useLang();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    if (!("indexedDB" in window)) return;
    let disposed = false;
    async function sync(force = false) {
      if (disposed || !navigator.onLine || (await active()) !== owner) return;
      const count = await flush(owner, force);
      if (count && !disposed) router.refresh();
    }
    const reconnect = () => void sync(true).catch(() => {});
    void activate(owner)
      .then(reconnect)
      .catch(() => {});
    window.addEventListener("online", reconnect);
    const retry = setInterval(() => void sync().catch(() => {}), 10000);
    return () => {
      disposed = true;
      clearInterval(retry);
      window.removeEventListener("online", reconnect);
    };
  }, [owner, router]);
  function logout() {
    startTransition(async () => {
      if ("indexedDB" in window) {
        const state = await account(owner).catch(() => null);
        if (
          state?.queue.length &&
          !window.confirm(
            lang === "es"
              ? "Hay cambios pendientes en este dispositivo. Solo se enviarán cuando vuelvas a esta cuenta. ¿Salir?"
              : "Pending edits will sync when you return to this account. Sign out?",
          )
        )
          return;
        if ((await active().catch(() => "")) === owner) await activate("").catch(() => {});
      }
      if ("serviceWorker" in navigator && "PushManager" in window) {
        try {
          const registration = await navigator.serviceWorker.getRegistration();
          const sub = await registration?.pushManager.getSubscription();
          if (sub) await sub.unsubscribe();
          for (const key of Object.keys(localStorage))
            if (key.startsWith("habits:notify:")) localStorage.removeItem(key);
        } catch {
          /* Logout must remain available without browser permissions. */
        }
      }
      const result = await attempt(signOut());
      if (result.error === "logout") window.location.replace("/login?error=logout");
      else if (result.error) toast.danger(t.errors.accessFail);
      else window.location.replace("/login");
    });
  }
  const pathname = usePathname();

  const firstName = name?.trim().split(/\s+/)[0];

  const LINKS = [
    { href: "/hoy", label: t.nav.today },
    { href: "/habitos", label: t.nav.habits },
    { href: "/informes", label: t.nav.reports },
    { href: "/ajustes", label: t.nav.settings },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-white/15 dark:border-white/10 bg-background/85 dark:bg-background/80 backdrop-blur-md md:backdrop-blur-xl">
      <div className={`mx-auto flex items-center justify-between px-5 py-3 ${containerClass}`}>
        <span className="text-sm font-semibold tracking-tight" translate="no">
          habits
        </span>
        <div className="flex items-center gap-1">
          <span className="mr-2 hidden max-w-[120px] truncate text-xs text-muted sm:block">{firstName}</span>
          <LanguageToggle />
          <ThemeToggle labelLight={t.themeToggle.toLight} labelDark={t.themeToggle.toDark} />
          <Button variant="ghost" size="sm" onPress={logout} isDisabled={pending}>
            {t.nav.signOut}
          </Button>
        </div>
      </div>
      <div className={`mx-auto overflow-x-auto px-5 pb-3 ${containerClass}`}>
        <Tabs selectedKey={pathname} onSelectionChange={(key) => router.push(String(key))}>
          <Tabs.List aria-label={t.nav.navLabel}>
            {LINKS.map((l) => (
              <Tabs.Tab key={l.href} id={l.href}>
                {l.label}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs>
      </div>
    </header>
  );
}
