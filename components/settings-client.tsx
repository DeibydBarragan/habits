"use client";

import { useState, useTransition } from "react";
import {PreferencePanel} from "./personal-tools";
import type {Preferences} from "@/lib/personal";
import { Pencil, User } from "lucide-react";
import { Button, Card, Input, Label, Spinner, TextField, toast, useOverlayState } from "@heroui/react";
import { useLang } from "@/components/language";
import { GlassModal } from "@/components/glass-modal";
import { exportJournal } from "@/actions/history";
import { attempt } from "@/lib/result";
import { updateProfile, resetStreaks, deleteAccount, setPassword } from "@/actions/account";

export function SettingsClient({ prefs,owner, name, email, hasPassword, canReset }: { prefs:Preferences; owner: string; canReset: boolean; name: string | null; email: string | null; hasPassword: boolean }) {
  const { t, lang } = useLang();
  const nameModal = useOverlayState();
  const [confirmReset, setConfirmReset] = useState(false);
  const [includeNotes,include]=useState(false);
  const [delText, setDelText] = useState("");

  const [busy, startAction] = useTransition();
  const [failure, setFailure] = useState("");
  function runDangerAction(action: "reset" | "delete") {
    setFailure("");
    startAction(async () => {
      const result = await attempt(action === "reset" ? resetStreaks() : deleteAccount());
      if (result.error === "logout") window.location.replace("/login?error=logout");
      else if (result.error) setFailure(t.errors[result.error]);
      else if (action === "delete") window.location.replace("/login");
      else setConfirmReset(false);
    });
  }

  function downloadHistory() {
    setFailure("");
    startAction(async () => {
      try {
        const data = await exportJournal(owner,includeNotes);
        if (!data) throw new Error();
        const a = document.createElement("a");
        a.download = "habits.json";
        a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      } catch {
        setFailure(t.reports.loadFailed);
      }
    });
  }

  const canDelete = delText.trim().toLowerCase() === t.settings.deletePhrase.toLowerCase();

  return (
    <div className="flex flex-col gap-4">
      {/* Profile Card */}
      <Card className="rounded-2xl border border-white/20 dark:border-white/10 bg-surface/80 dark:bg-zinc-900/70 backdrop-blur-md shadow-xs">
        <Card.Content className="p-4 sm:p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground shadow-xs">
              <User size={19} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold">{name ?? "—"}</p>
              <p className="truncate text-xs text-muted tabular-nums">{email}</p>
            </div>
            <Button
              isIconOnly
              variant="ghost"
              size="sm"
              aria-label={t.categories.edit}
              className="h-9 w-9 rounded-xl text-muted hover:text-foreground hover:bg-white/10 dark:hover:bg-white/5"
              onPress={() => nameModal.open()}
            >
              <Pencil size={15} />
            </Button>
          </div>
        </Card.Content>
      </Card>

      {/* Edit Profile Modal */}
      <PreferencePanel owner={owner} initial={prefs}/>
      <GlassModal
        state={nameModal}
        title={t.settings.profile}
        icon={<User size={18} className="text-accent" />}
        maxWidth="sm"
      >
        <NameForm key={name ?? ""} current={name ?? ""} onDone={() => nameModal.close()} />
      </GlassModal>

      {/* Password Card */}
      <Card className="rounded-2xl border border-white/20 dark:border-white/10 bg-surface/80 dark:bg-zinc-900/70 backdrop-blur-md shadow-xs">
        <Card.Content className="p-4 sm:p-5">
          <PasswordForm key={String(hasPassword)} hasPassword={hasPassword} />
        </Card.Content>
      </Card>

      {/* Danger Zone Card */}
      <Card className="rounded-2xl border border-danger/30 bg-danger/5 backdrop-blur-md shadow-xs">
        <Card.Content className="p-5">
          <p className="text-sm font-semibold text-danger">{t.settings.danger}</p>
          {failure && <p role="alert" className="text-sm text-danger">{failure}</p>}
          {canReset && (!confirmReset ? (
            <Button
              variant="danger-soft"
              className="mt-3 rounded-xl"
              onPress={() => setConfirmReset(true)}
            >
              {t.settings.resetTitle}
            </Button>
          ) : (
            <div className="mt-3 flex flex-col gap-2 p-3 rounded-xl bg-danger/10 border border-danger/20">
              <p className="text-xs text-foreground font-medium">{t.settings.resetMsg}</p>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" className="rounded-lg" onPress={() => setConfirmReset(false)}>
                  {t.del.cancel}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  className="rounded-lg"
                  isDisabled={busy}
                  onPress={() => runDangerAction("reset")}
                >
                  {t.settings.resetTitle}
                </Button>
              </div>
            </div>
          ))}
          {canReset && <p className="mt-2 text-xs text-muted">{t.settings.resetHint}</p>}
          <div className="mt-4 border-t border-danger/20 pt-4">
            <p className="text-sm font-semibold text-foreground">{t.settings.deleteTitle}</p>
            <p className="mt-1 text-xs text-muted">{t.settings.deleteHint}</p>
            <label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={includeNotes} onChange={e=>include(e.target.checked)}/>{lang==="es"?"Incluir notas privadas en este JSON":"Include private notes in this JSON"}</label>
            <button type="button" className="mt-3 text-sm underline" disabled={busy} onClick={downloadHistory}>
              {lang === "es" ? "Descargar todo el historial, incluidos los hábitos archivados (JSON)" : "Download all history, including archived habits (JSON)"}
            </button>
            <TextField fullWidth name="del" value={delText} onChange={(v: string) => setDelText(v)} className="mt-3">
              <Label>{t.settings.deleteType(t.settings.deletePhrase)}</Label>
              <Input
                placeholder={t.settings.deletePh}
                spellCheck={false}
                className="mt-1 rounded-xl bg-surface/50 dark:bg-zinc-900/50 border-border/60"
              />
            </TextField>
            <form action={() => runDangerAction("delete")} className="mt-3">
              <Button
                variant="danger"
                type="submit"
                className="rounded-xl"
                isDisabled={!canDelete || busy}
              >
                {t.settings.deleteTitle}
              </Button>
            </form>
          </div>
        </Card.Content>
      </Card>
    </div>
  );
}

export function PasswordForm({ hasPassword, recovery = false }: { hasPassword: boolean; recovery?: boolean }) {
  const { t } = useLang();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function handle(fd: FormData) {
    const password = String(fd.get("password") ?? "");
    const confirm = String(fd.get("confirm") ?? "");
    if (password !== confirm) {
      setError(t.settings.passMismatch);
      return;
    }
    startTransition(async () => {
      setError(undefined);
      const res = await attempt(setPassword(fd));
      if (res.error) setError(t.errors[res.error]);
      else if (recovery) window.location.replace("/hoy");
      else {
        toast.success(t.settings.passSaved);
        (document.getElementById("password-form") as HTMLFormElement | null)?.reset();
      }
    });
  }

  return (
    <form id="password-form" onSubmit={e => { e.preventDefault(); handle(new FormData(e.currentTarget)); }} className="flex flex-col gap-4">
      <div>
        <p className="text-sm font-semibold">
          {recovery ? "" : hasPassword ? t.settings.changePassword : t.settings.createPassword}
        </p>
        {!hasPassword && (
          <p className="mt-1 text-xs text-muted">{t.settings.createPasswordHint}</p>
        )}
      </div>
      <TextField fullWidth isRequired name="password" type="password">
        <Label className="text-xs font-semibold">{t.settings.newPassword}</Label>
        <Input
          placeholder="••••••••"
          autoComplete="new-password"
          className="mt-1 rounded-xl glass-input"
        />
      </TextField>
      <TextField fullWidth isRequired name="confirm" type="password">
        <Label className="text-xs font-semibold">{t.settings.confirmPassword}</Label>
        <Input
          placeholder="••••••••"
          autoComplete="new-password"
          className="mt-1 rounded-xl glass-input"
        />
      </TextField>
      {error && (
        <p aria-live="polite" className="text-xs text-danger">
          {error}
        </p>
      )}
      <div className="pt-2 flex justify-end">
        <Button
          fullWidth
          variant="primary"
          type="submit"
          isDisabled={pending}
          className="rounded-xl shadow-xs font-semibold"
        >
          {pending ? (
            <span className="flex items-center gap-2">
              <Spinner size="sm" color="current" /> {t.settings.saving}
            </span>
          ) : (
            recovery ? t.access.change : t.settings.save
          )}
        </Button>
      </div>
    </form>
  );
}

function NameForm({ current, onDone }: { current: string; onDone: () => void }) {
  const { t } = useLang();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function handle(fd: FormData) {
    startTransition(async () => {
      setError(undefined);
      const res = await attempt(updateProfile(fd));
      if (res?.error) setError(t.errors[res.error]);
      else {
        toast.success(t.settings.saved);
        onDone();
      }
    });
  }

  return (
    <form onSubmit={e => { e.preventDefault(); handle(new FormData(e.currentTarget)); }} className="flex flex-col gap-4">
      <TextField fullWidth isRequired name="name" defaultValue={current} autoFocus>
        <Label className="text-xs font-semibold">{t.settings.name}</Label>
        <Input
          autoComplete="name"
          maxLength={40}
          spellCheck={false}
          className="mt-1 rounded-xl glass-input"
        />
      </TextField>
      {error && (
        <p aria-live="polite" className="text-xs text-danger">
          {error}
        </p>
      )}
      <div className="pt-2 flex justify-end">
        <Button
          fullWidth
          variant="primary"
          type="submit"
          isDisabled={pending}
          className="rounded-xl shadow-xs font-semibold"
        >
          {pending ? (
            <span className="flex items-center gap-2">
              <Spinner size="sm" color="current" /> {t.settings.saving}
            </span>
          ) : (
            t.settings.save
          )}
        </Button>
      </div>
    </form>
  );
}
