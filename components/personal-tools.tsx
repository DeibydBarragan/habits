"use client";
import { useState, useTransition } from "react";
import { useLang } from "./language";
import { dailyNote, savePreferences, exportCalendar } from "@/actions/personal";
import type { Preferences } from "@/lib/personal";

const field = "rounded-xl border border-border bg-surface px-3 py-2 text-sm";
const button =
  "rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground disabled:opacity-50";
export function PreferencePanel({ owner, initial }: { owner: string; initial: Preferences }) {
  const { lang, t } = useLang(),
    es = lang === "es";
  const [prefs, update] = useState(initial);
  const [message, say] = useState("");
  const [busy, run] = useTransition();
  const options = [
    [
      "singlesFirst",
      "Mostrar hábitos individuales antes de las rutinas",
      "Show individual habits before routines",
    ],
    ["shortcuts", "Accesos rápidos en Hoy", "Quick links in Today"],
    ["templates", "Mostrar plantillas de rutinas", "Show routine templates"],
    ["celebrate", "Reconocer avances en Hábitos", "Recognize progress in Habits"],
    ["suggest", "Sugerir horarios según mis registros", "Suggest times based on my entries"],
  ] as const;
  return (
    <section className="rounded-2xl border border-border bg-surface p-5 text-sm">
      <h2 className="mb-4 font-semibold">{es ? "Personalización" : "Personalization"}</h2>
      <fieldset disabled={busy} className="flex flex-col items-start gap-3">
        <label>
          {es ? "Al iniciar sesión" : "After sign-in"}{" "}
          <select
            className={field}
            value={prefs.home}
            onChange={(e) => {
              update({ ...prefs, home: e.target.value as Preferences["home"] });
              say("");
            }}
          >
            {(["hoy", "habitos", "informes", "ajustes"] as const).map((v, i) => (
              <option key={v} value={v}>
                {[t.nav.today, t.nav.habits, t.nav.reports, t.nav.settings][i]}
              </option>
            ))}
          </select>
        </label>
        {options.map(([key, a, b]) => (
          <label className="flex items-center gap-2" key={key}>
            <input
              className="size-4"
              type="checkbox"
              checked={prefs[key]}
              onChange={(e) => {
                update({ ...prefs, [key]: e.target.checked });
                say("");
              }}
            />
            {es ? a : b}
          </label>
        ))}
        <button
          className={button}
          onClick={() =>
            run(async () =>
              say(
                (await savePreferences(owner, prefs).catch(() => false))
                  ? es
                    ? "Preferencias guardadas"
                    : "Preferences saved"
                  : t.errors.saveFail,
              ),
            )
          }
        >
          {es ? "Guardar preferencias" : "Save preferences"}
        </button>
        <p className="mt-2 border-t border-border pt-4 text-muted">
          {es
            ? "Calendario de 30 días con nombres y fechas de hábitos activos. Sin notas ni avisos. Es una copia, no se actualiza automáticamente."
            : "30-day calendar with active habit names and dates. No notes or reminders. This copy does not update automatically."}
        </p>
        <button
          className={field}
          onClick={() =>
            run(async () => {
              say("");
              const data = await exportCalendar(owner).catch(() => null);
              if (!data) {
                say(t.reports.loadFailed);
                return;
              }
              const a = document.createElement("a");
              a.href = URL.createObjectURL(new Blob([data], { type: "text/calendar;charset=utf-8" }));
              a.download = "habits.ics";
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            })
          }
        >
          {es ? "Descargar calendario (.ics)" : "Download calendar (.ics)"}
        </button>
      </fieldset>
      <p role="status" className="mt-2">
        {message}
      </p>
    </section>
  );
}

export function Note({ owner, day }: { owner: string; day: string }) {
  const { lang, t } = useLang(),
    es = lang === "es";
  const [note, set] = useState<{ body: string; revision: string | null }>();
  const [message, say] = useState("");
  const [busy, run] = useTransition();
  const title = es ? "Nota privada" : "Private note";
  function sync(save: boolean) {
    run(async () => {
      const result = await dailyNote(owner, day, save ? note : undefined).catch(() => null);
      if (!result) {
        say(
          save
            ? es
              ? "No se guardó. Comprobá la conexión o revisá si cambió en otro dispositivo."
              : "Not saved. Check your connection or changes on another device."
            : t.reports.loadFailed,
        );
        return;
      }
      set(result);
      say(
        save ? (result.revision ? (es ? "Guardada" : "Saved") : es ? "Nota eliminada" : "Note deleted") : "",
      );
    });
  }
  return (
    <section className="mx-auto mt-5 max-w-2xl rounded-2xl border border-border p-4 text-sm">
      {note ? (
        <>
          <label>
            {title} · {day}
            <textarea
              className={field + " mt-2 block w-full"}
              rows={3}
              maxLength={2000}
              disabled={busy}
              value={note.body}
              onChange={(e) => {
                set({ ...note, body: e.target.value });
                say("");
              }}
            />
          </label>
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              className={button}
              disabled={busy || (!note.revision && !note.body.trim())}
              onClick={() => sync(true)}
            >
              {note.body.trim() || !note.revision
                ? es
                  ? "Guardar nota"
                  : "Save note"
                : es
                  ? "Eliminar nota"
                  : "Delete note"}
            </button>
            <button
              disabled={busy}
              onClick={() => {
                set(undefined);
                say("");
              }}
            >
              {es ? "Cerrar sin guardar" : "Close without saving"}
            </button>
          </div>
        </>
      ) : (
        <button className="font-semibold text-accent" disabled={busy} onClick={() => sync(false)}>
          {title} · {day}
        </button>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
