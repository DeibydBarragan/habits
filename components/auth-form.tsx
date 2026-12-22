"use client";

import { useState, useTransition } from "react";
import {
  Button,
  Description,
  Input,
  Label,
  Spinner,
  TextField,
} from "@heroui/react";
import Link from "next/link";
import { requestLink, signIn, signUp, signInWithGoogle } from "@/actions/auth";
import { useLang } from "@/components/language";

type Mode = "login" | "register" | "recovery" | "signup";
type Issue = "expired" | "google" | "logout";

export function LoginForm({ mode, issue }: { mode: Mode; issue?: Issue }) {
  return <AccessForm mode={mode} issue={issue} />;
}

export function RegisterForm() {
  return <AccessForm mode="register" />;
}

function AccessForm({ mode, issue }: { mode: Mode; issue?: Issue }) {
  const { t } = useLang();
  const [error, setError] = useState(issue ? t.errors[issue] : "");
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  const [confirm, setConfirm] = useState(mode === "signup");
  const registration = mode === "register";
  const recovery = mode === "recovery";
  const credentials = !confirm && !recovery;

  function handle(form: FormData) {
    setError("");
    setNotice("");
    startTransition(async () => {
      try {
        if (!credentials) {
          const result = await requestLink(String(form.get("email")), recovery ? "recovery" : "signup");
          if (result.error) setError(t.errors[result.error]);
          else setNotice(recovery ? t.access.sent : t.access.resent);
          return;
        }
        const result = await (registration ? signUp(form) : signIn(form));
        if (result.error) setError(t.errors[result.error]);
        else if ("pending" in result) {
          setConfirm(true);
          setNotice(t.access.pending);
        } else window.location.replace("/hoy");
      } catch {
        setError(t.errors.accessFail);
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={event => { event.preventDefault(); handle(new FormData(event.currentTarget)); }} className="flex flex-col gap-4">
        {registration && credentials && <TextField fullWidth name="name">
          <Label>{t.register.name}</Label>
          <Input placeholder={t.register.namePh} autoComplete="name" maxLength={80} />
        </TextField>}
        <TextField fullWidth isRequired name="email" type="email">
          <Label>{t.login.email}</Label>
          <Input placeholder="tu@correo.com" autoComplete="email" spellCheck={false} />
        </TextField>
        {credentials && <TextField fullWidth isRequired name="password" type="password">
          <Label>{t.login.password}</Label>
          <Input placeholder="••••••••" autoComplete={registration ? "new-password" : "current-password"} />
          {registration && <Description>{t.register.passHint}</Description>}
        </TextField>}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {notice && <p role="status" className="text-sm">{notice}</p>}
        <Button fullWidth variant="primary" type="submit" isDisabled={pending}>
          {pending && <Spinner size="sm" color="current" />}
          {confirm ? t.access.resend : recovery ? t.access.send : registration ? t.register.create : t.login.signIn}
        </Button>
      </form>
      {issue === "expired" && (
        <Link className="text-center text-sm text-accent"
          href={recovery ? "/login?mode=signup" : "/login?mode=recovery"}>
          {recovery ? t.access.resend : t.access.forgot}
        </Link>
      )}
      {!credentials ? (
        <Link className="text-center text-sm text-accent" href="/login" onClick={() => {
          setConfirm(false);
          setNotice("");
          setError("");
        }}>{t.access.back}</Link>
      ) : <>
        {!registration && <Link className="text-center text-sm text-accent" href="/login?mode=recovery">{t.access.forgot}</Link>}
        <GoogleButton />
      </>}
    </div>
  );
}

function GoogleButton({ label }: { label?: string }) {
  const { t } = useLang();
  const text = label ?? t.login.google;
  return (
    <form action={signInWithGoogle}>
      <Button fullWidth variant="outline" type="submit">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
          <path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.3H12v4.5h6.5c-.1 1.1-.8 2.7-2.4 3.8l-.1.1 3.5 2.7.2.1c2.2-2 3.8-5 3.8-8.9z" />
          <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.8-2.9c-1 .7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.8-5l-.1.1-3.6 2.8v.1C3.5 21.4 7.5 24 12 24z" />
          <path fill="#FBBC05" d="M5.2 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.7.4-2.4l-.1-.1-3.5-2.7-.1.1C.5 8.7 0 10.3 0 12s.5 3.3 1.5 4.8l3.7-2.4z" />
          <path fill="#EA4335" d="M12 4.7c1.8 0 3 .8 3.7 1.4l3.3-3.2C17.9 1.1 15.2 0 12 0 7.5 0 3.5 2.6 1.5 6.8l3.7 2.9c1-2.9 3.7-5 6.8-5z" />
        </svg>
        {text}
      </Button>
    </form>
  );
}
