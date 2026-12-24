"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, GripVertical, X } from "lucide-react";
import { Button } from "@heroui/react";
import type { Habit, HabitChain } from "@/lib/types";
import { attempt } from "@/lib/result";
import { saveRoutine } from "@/actions/routines";
import { templates, templateSteps, normalized } from "@/lib/personal";
import { GlassModal } from "./glass-modal";
import { useLang } from "./language";

type Step = { key: string; name: string; id?: string };
const field = "w-full min-w-0 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm";
export function RoutineEditor({
  showTemplates,
  chain,
  habits,
  chains,
  close,
}: {
  showTemplates: boolean;
  chain: HabitChain | null;
  habits: Habit[];
  chains: HabitChain[];
  close: () => void;
}) {
  const { lang, t } = useLang();
  const es = lang === "es";
  const [id, setId] = useState(chain?.id ?? null);
  const [name, setName] = useState(chain?.name ?? "");
  const [time, setTime] = useState(chain?.time === "anytime" ? "" : (chain?.time ?? ""));
  const [steps, setSteps] = useState<Step[]>(
    () => chain?.habits.map((h) => ({ key: h.id, id: h.id, name: h.name })) ?? [],
  );
  const [preview, choose] = useState<number | null>(null);
  const [choices, setChoices] = useState<string[]>([]);
  const options = preview === null ? [] : templateSteps(preview, lang, habits);
  function pick(index: number) {
    choose(index);
    setChoices(templateSteps(index, lang, habits).map((step) => step.matches[0]?.id ?? "new"));
  }
  function addTemplate() {
    if (preview === null) return;
    const next = [...steps];
    options.forEach((step, i) => {
      if (!choices[i]) return;
      const match = step.matches.find((h) => h.id === choices[i]);
      if (next.some((s) => (match ? s.id === match.id : normalized(s.name) === normalized(step.name))))
        return;
      next.push(
        match
          ? { key: match.id, id: match.id, name: match.name }
          : { key: crypto.randomUUID(), name: step.name },
      );
    });
    setSteps(next);
    if (!name.trim()) setName(templates[preview][0][es ? 0 : 1]);
    choose(null);
  }
  const [draft, setDraft] = useState("");
  const [error, setError] = useState(false);
  const [busy, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  function move(i: number, j: number) {
    if (i < 0 || j < 0 || j >= steps.length || i >= steps.length) return;
    const next = [...steps];
    next.splice(j, 0, ...next.splice(i, 1));
    setSteps(next);
  }
  function submit(disable: boolean) {
    setError(false);
    start(async () => {
      const result = await attempt(
        saveRoutine({
          id,
          name,
          time: time || null,
          disable,
          steps: steps.map((s) => (s.id ? { id: s.id } : { name: s.name })),
        }),
      );
      if (result.error) setError(true);
      else close();
    });
  }
  const title = id ? t.views.editChain : es ? "Nueva rutina" : "New routine";
  const custom = !!time && !["morning", "afternoon", "night"].includes(time);
  return (
    <GlassModal title={title} isOpen onClose={close} maxWidth="lg">
      <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4 text-sm">
        {!id && showTemplates && (
          <details className="rounded-xl border border-border p-3">
            <summary className="cursor-pointer font-semibold text-accent">
              {es ? "Empezar con una plantilla" : "Start with a template"}
            </summary>
            <div className="mt-3 flex flex-wrap gap-2">
              {templates.map(([title], i) => (
                <button
                  key={i}
                  aria-pressed={preview === i}
                  onClick={() => pick(i)}
                  className="rounded-lg border border-border px-3 py-2 aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                >
                  {title[es ? 0 : 1]}
                </button>
              ))}
            </div>
            {preview !== null && (
              <div className="mt-3 grid gap-3">
                {options.map(({ name, matches }, i) => (
                  <label className="grid min-w-0 gap-1" key={name}>
                    {name}
                    <select
                      className={field}
                      value={choices[i]}
                      onChange={(e) => setChoices(choices.map((v, j) => (j === i ? e.target.value : v)))}
                    >
                      {matches.map((h) => (
                        <option key={h.id} value={h.id}>
                          {es ? "Reutilizar" : "Reuse"} · {h.name}
                        </option>
                      ))}
                      {!matches.length && <option value="new">{es ? "Crear hábito" : "Create habit"}</option>}
                      <option value="">{es ? "Omitir" : "Skip"}</option>
                    </select>
                  </label>
                ))}
                <button
                  className="justify-self-start font-semibold text-accent"
                  disabled={!choices.some(Boolean)}
                  onClick={addTemplate}
                >
                  {es ? "Añadir pasos elegidos" : "Add selected steps"}
                </button>
              </div>
            )}
          </details>
        )}
        <label>
          {es ? "Nombre de la rutina" : "Routine name"}
          <input className={field} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="flex gap-2">
          <select
            className={field}
            aria-label={es ? "Horario" : "Schedule"}
            value={custom ? "custom" : time}
            onChange={(e) => setTime(e.target.value === "custom" ? "08:00" : e.target.value)}
          >
            <option value="">{t.views.anytime}</option>
            {(["morning", "afternoon", "night"] as const).map((k) => (
              <option key={k} value={k}>
                {t.views[k]}
              </option>
            ))}
            <option value="custom">{es ? "Hora exacta" : "Exact time"}</option>
          </select>
          {custom && (
            <input
              aria-label={es ? "Hora" : "Time"}
              type="time"
              className={field}
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          )}
        </div>
        <select
          className={field}
          aria-label={es ? "Añadir hábito" : "Add habit"}
          value=""
          onChange={(e) => {
            const h = habits.find((item) => item.id === e.target.value);
            if (h) setSteps([...steps, { key: h.id, id: h.id, name: h.name }]);
          }}
        >
          <option value="">{es ? "Añadir hábito existente" : "Add existing habit"}</option>
          {habits
            .filter((h) => !steps.some((s) => s.id === h.id))
            .map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
        </select>
        <div className="flex gap-2">
          <input
            className={field}
            placeholder={t.habit.new}
            aria-label={t.habit.new}
            value={draft}
            maxLength={80}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button
            isDisabled={!draft.trim()}
            variant="secondary"
            onPress={() => {
              setSteps([...steps, { key: crypto.randomUUID(), name: draft.trim() }]);
              setDraft("");
            }}
          >
            {es ? "Añadir" : "Add"}
          </Button>
        </div>
        <ol aria-live="polite" className="divide-y divide-border">
          {steps.map((s, i) => {
            const shared = chains.some((c) => c.id !== id && c.habits.some((h) => h.id === s.id));
            return (
              <li
                key={s.key}
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/plain", s.key)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  move(
                    steps.findIndex((x) => x.key === e.dataTransfer.getData("text/plain")),
                    i,
                  );
                }}
                className="flex items-center gap-1 py-2"
              >
                <GripVertical size={16} className="shrink-0 cursor-grab text-muted" />
                <span className="min-w-0 flex-1 break-words">
                  {i + 1}. {s.name}
                  {shared && (
                    <small className="block text-muted">
                      {es
                        ? "Se registra una vez para todas las rutinas"
                        : "One entry counts for all routines"}
                    </small>
                  )}
                </span>
                <button
                  className="grid size-9 place-items-center disabled:opacity-25"
                  aria-label={(es ? "Subir " : "Move up ") + s.name}
                  disabled={!i}
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowUp size={17} />
                </button>
                <button
                  className="grid size-9 place-items-center disabled:opacity-25"
                  aria-label={(es ? "Bajar " : "Move down ") + s.name}
                  disabled={i === steps.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown size={17} />
                </button>
                <button
                  className="grid size-9 place-items-center"
                  aria-label={(es ? "Quitar " : "Remove ") + s.name}
                  onClick={() => setSteps(steps.filter((x) => x !== s))}
                >
                  <X size={17} />
                </button>
              </li>
            );
          })}
        </ol>
        <p className="rounded-xl bg-accent/10 p-3 text-sm break-words">
          {steps.length
            ? steps.map((s) => s.name).join(" → ")
            : es
              ? "Añade el primer paso"
              : "Add the first step"}
        </p>
        {error && (
          <p role="alert" className="text-danger">
            {t.errors.saveFail}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {id && (
            <>
              <button
                onClick={() => {
                  setId(null);
                  setName((es ? "Copia de " : "Copy of ") + name.slice(0, 90));
                  setConfirm(false);
                }}
              >
                {es ? "Duplicar" : "Duplicate"}
              </button>
              <button className="text-danger" onClick={() => (confirm ? submit(true) : setConfirm(true))}>
                {confirm
                  ? es
                    ? "Confirmar desactivación"
                    : "Confirm deactivation"
                  : es
                    ? "Desactivar"
                    : "Deactivate"}
              </button>
            </>
          )}
          <Button
            className="ml-auto"
            variant="primary"
            isDisabled={busy || !name.trim() || !steps.length || !!draft.trim()}
            onPress={() => submit(false)}
          >
            {es ? "Guardar rutina" : "Save routine"}
          </Button>
        </div>
      </fieldset>
    </GlassModal>
  );
}
