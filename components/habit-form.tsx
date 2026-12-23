"use client";

import { useMemo, useState, useTransition } from "react";
import dynamic from "next/dynamic";
import {
  Button,
  Input,
  Label,
  Spinner,
  TextField,
} from "@heroui/react";
import { useLang } from "@/components/language";
import { attempt } from "@/lib/result";
const SearchableSelect = dynamic(
  () => import("@/components/searchable-select").then((m) => m.SearchableSelect),
  { ssr: false }
);
import { PALETTE_12, type Habit, type HabitCategory, type HabitCounter } from "@/lib/types";
import { createHabit, updateHabit } from "@/actions/habits";
import { Check, Plus, Trash2 } from "lucide-react";

const DAYS = [1, 2, 3, 4, 5, 6, 7];
const DAY_SHORT_ES = ["L", "M", "X", "J", "V", "S", "D"];
const DAY_SHORT_EN = ["M", "T", "W", "T", "F", "S", "S"];

export function HabitForm({
  categories,
  habits,
  initial,
  allowZero = false,
  onDone,
}: {
  categories: HabitCategory[];
  habits: Habit[];
  initial?: Habit;
  allowZero?: boolean;
  onDone?: () => void;
}) {
  const { lang, t } = useLang();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [copy,setCopy] = useState(false);
  const [title,setTitle] = useState(initial?.name ?? "");
  const [type, setType] = useState<"build" | "avoid">(initial?.type ?? "build");
  const minimum = allowZero && type === "avoid" ? 0 : 1;
  const [tracking, setTracking] = useState<"check" | "count">(initial?.tracking_mode ?? "check");
  const [counterMode, setCounterMode] = useState<"single" | "multi">(
    initial?.counters && initial.counters.length > 0 ? "multi" : "single"
  );
  const [counters, setCounters] = useState<HabitCounter[]>(
    initial?.counters && initial.counters.length > 0 ? initial.counters : []
  );
  const [catId, setCatId] = useState(initial ? initial.category_id ?? "" : categories[0]?.id ?? "");
  const [nextHabitId, setNextHabitId] = useState<string | null>(initial?.next_habit_id ?? null);
  const catColor = categories.find((c) => c.id === catId)?.color ?? PALETTE_12[7];
  const [color, setColor] = useState(initial?.color ?? catColor);
  const [colorTouched, setColorTouched] = useState(!!initial);
  const [days, setDays] = useState<number[]>(initial?.days_active ?? [1, 2, 3, 4, 5, 6, 7]);

  const shownColor = colorTouched ? color : catColor;
  const dayLabels = lang === "es" ? DAY_SHORT_ES : DAY_SHORT_EN;

  const categoryOptions = useMemo(() => {
    return categories.map((c) => ({
      id: c.id,
      label: c.name,
      color: c.color,
      icon: c.icon,
    }));
  }, [categories]);

  const nextHabitOptions = useMemo(() => {
    return habits
      .filter((h) => h.id !== initial?.id)
      .map((h) => {
        const c = categories.find((cat) => cat.id === h.category_id);
        return {
          id: h.id,
          label: h.name,
          sublabel: c?.name,
          color: h.color,
          icon: c?.icon,
        };
      });
  }, [habits, initial?.id, categories]);

  function handleAddCounter() {
    setCounters((prev) => [
      ...prev,
      {
        id: `cnt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        name: "",
        target_count: 1,
        unit: "",
      },
    ]);
  }

  function handleRemoveCounter(id: string) {
    setCounters((prev) => prev.filter((c) => c.id !== id));
  }

  function handleUpdateCounter(id: string, updates: Partial<HabitCounter>) {
    setCounters((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...updates } : c))
    );
  }

  function switchCounterMode(mode: "single" | "multi") {
    setCounterMode(mode);
    if (mode === "multi" && counters.length === 0) {
      setCounters([
        {
          id: `cnt_${Date.now()}_1`,
          name: "",
          target_count: 1,
          unit: "",
        },
        {
          id: `cnt_${Date.now()}_2`,
          name: "",
          target_count: 1,
          unit: "",
        },
      ]);
    }
  }

  function toggleDay(d: number) {
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));
  }

  function handle(fd: FormData) {
    fd.set("type", type);
    fd.set("category_id", catId);
    fd.set("next_habit_id", copy ? "" : nextHabitId || "");
    fd.set("tracking_mode", tracking);
    fd.set("color", shownColor);
    fd.set("days_active", days.join(","));

    if (tracking === "count") {
      if (counterMode === "multi") {
        const validCounters = counters.filter((c) => c.name.trim().length > 0);
        if (validCounters.length === 0) {
          setError(t.errors.needTarget);
          return;
        }
        fd.set("counters", JSON.stringify(validCounters));
      } else {
        fd.set("counters", "[]");
      }
    } else {
      fd.set("counters", "[]");
    }

    startTransition(async () => {
      setError(undefined);
      const res = await attempt(initial && !copy ? updateHabit(initial.id, fd) : createHabit(fd));
      if (res.error) {
        setError(t.errors[res.error]);
      } else {
        onDone?.();
      }
    });
  }

  return (
    <form onSubmit={e => { e.preventDefault(); handle(new FormData(e.currentTarget)); }} className="flex flex-col gap-4">
      <TextField fullWidth isRequired name="name" value={title} onChange={setTitle}>
        <Label className="text-xs font-semibold">{t.habit.name}</Label>
        <Input
          placeholder={type === "build" ? t.habit.namePhBuild : t.habit.namePhAvoid}
          spellCheck={false}
          className="mt-1 rounded-xl glass-input"
        />
      </TextField>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold">{t.habit.type}</span>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label={t.habit.type}>
          {(["build", "avoid"] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={type === k}
              onClick={() => setType(k)}
              className={`rounded-2xl p-3 text-left transition-all cursor-pointer ${
                type === k
                  ? "border border-accent bg-accent/20 ring-1 ring-accent/30 shadow-xs"
                  : "glass-btn"
              }`}
            >
              <span className={`block text-sm font-semibold ${type === k ? "text-accent" : "text-foreground"}`}>
                {k === "build" ? t.habit.build : t.habit.avoid}
              </span>
              <span className="block text-xs text-muted mt-0.5">
                {k === "build" ? t.habit.buildHint : t.habit.avoidHint}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <SearchableSelect
          label={t.habit.category}
          placeholder={lang === "es" ? "Sin categoría" : "Uncategorized"}
          searchPlaceholder={t.habit.choose}
          options={categoryOptions}
          value={catId}
          onChange={(val) => {
            setCatId(val ?? "");
          }}
          allowClear
          emptyLabel={lang === "es" ? "Sin categoría" : "Uncategorized"}
        />
        <input type="hidden" name="category_id" value={catId} />
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold">{t.habit.color}</span>
        <div className="grid grid-cols-6 gap-1.5" role="group" aria-label={t.habit.color}>
          {PALETTE_12.map((c) => {
            const sel = shownColor.toUpperCase() === c;
            return (
              <button
                key={c}
                type="button"
                aria-pressed={sel}
                aria-label={c}
                onClick={() => { setColor(c); setColorTouched(true); }}
                className={`flex h-9 items-center justify-center rounded-xl transition-all cursor-pointer ${
                  sel ? "ring-2 ring-offset-2 ring-accent scale-105" : "hover:scale-105 opacity-85 hover:opacity-100"
                }`}
                style={{ backgroundColor: c + "35" }}
              >
                <span style={{ color: c }}>
                  {sel ? <Check size={16} strokeWidth={2.5} /> : <span className="h-4 w-4 rounded-full shadow-xs" style={{ backgroundColor: c }} />}
                </span>
              </button>
            );
          })}
        </div>
        <span className="text-xs text-muted">{t.habit.colorHint}</span>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold">{t.habit.days}</span>
        <div className="grid grid-cols-7 gap-1" role="group" aria-label={t.habit.days}>
          {DAYS.map((d, i) => {
            const on = days.includes(d);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                onClick={() => toggleDay(d)}
                className={`h-9 rounded-xl text-sm font-semibold tabular-nums transition-all cursor-pointer ${
                  on
                    ? "bg-accent text-accent-foreground shadow-xs"
                    : "glass-btn text-muted hover:text-foreground"
                }`}
              >
                {dayLabels[i]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold">{t.habit.tracking}</span>
        <div className="grid grid-cols-2 gap-2">
          {(["check", "count"] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={tracking === k}
              onClick={() => setTracking(k)}
              className={`rounded-2xl p-3 text-sm font-medium transition-all cursor-pointer ${
                tracking === k
                  ? "border border-accent bg-accent/20 ring-1 ring-accent/30 text-accent font-semibold shadow-xs"
                  : "glass-btn text-muted hover:text-foreground"
              }`}
            >
              {k === "check" ? t.habit.simple : t.habit.counter}
            </button>
          ))}
        </div>
      </div>

      {tracking === "count" && (
        <div className="flex flex-col gap-3 p-3.5 rounded-2xl glass-input">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold">{t.habit.counterMode}</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                aria-pressed={counterMode === "single"}
                onClick={() => switchCounterMode("single")}
                className={`rounded-xl px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                  counterMode === "single"
                    ? "border border-accent bg-accent/20 text-accent font-semibold shadow-xs"
                    : "glass-btn text-muted hover:text-foreground"
                }`}
              >
                {t.habit.singleCounter}
              </button>
              <button
                type="button"
                aria-pressed={counterMode === "multi"}
                onClick={() => switchCounterMode("multi")}
                className={`rounded-xl px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                  counterMode === "multi"
                    ? "border border-accent bg-accent/20 text-accent font-semibold shadow-xs"
                    : "glass-btn text-muted hover:text-foreground"
                }`}
              >
                {t.habit.multiCounter}
              </button>
            </div>
          </div>

          {counterMode === "single" ? (
            <div className="grid grid-cols-2 gap-3">
              <TextField fullWidth name="target_count" type="number" defaultValue={String(initial?.target_count ?? 8)}>
                <Label className="text-xs font-semibold">{t.habit.target}</Label>
                <Input inputMode="numeric" min={minimum} className="mt-1 rounded-xl glass-input" />
              </TextField>
              <TextField fullWidth name="unit" defaultValue={initial?.unit ?? ""}>
                <Label className="text-xs font-semibold">{t.habit.unit}</Label>
                <Input placeholder={t.habit.unitPh} spellCheck={false} className="mt-1 rounded-xl glass-input" />
              </TextField>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-col gap-2">
                {counters.map((c,index) => (
                  <div key={c.id} className="flex items-center gap-2 glass-input p-2 rounded-xl shadow-xs">
                    <input
                      type="text"
                      aria-label={t.habit.counterNamePh+" "+(index+1)} placeholder={t.habit.counterNamePh}
                      value={c.name}
                      onChange={(e) => handleUpdateCounter(c.id, { name: e.target.value })}
                      className="flex-1 min-w-0 text-xs h-8 rounded-lg bg-white/20 dark:bg-white/[0.06] border border-white/10 px-2.5 outline-none focus:border-accent text-foreground"
                      spellCheck={false}
                    />
                    <input
                      type="number"
                      min={minimum}
                      aria-label={t.habit.counterTarget+" "+(index+1)} placeholder={t.habit.counterTarget}
                      value={c.target_count ?? ""}
                      onChange={(e) => handleUpdateCounter(c.id, { target_count: Math.max(minimum, Number(e.target.value)) })}
                      className="w-16 shrink-0 text-xs h-8 rounded-lg bg-white/20 dark:bg-white/[0.06] border border-white/10 px-2 text-center outline-none focus:border-accent text-foreground tabular-nums"
                    />
                    <input
                      type="text"
                      aria-label={t.habit.counterUnit+" "+(index+1)} placeholder={t.habit.counterUnit}
                      value={c.unit ?? ""}
                      onChange={(e) => handleUpdateCounter(c.id, { unit: e.target.value || null })}
                      className="w-20 shrink-0 text-xs h-8 rounded-lg bg-white/20 dark:bg-white/[0.06] border border-white/10 px-2 outline-none focus:border-accent text-foreground"
                      spellCheck={false}
                    />
                    {counters.length > 1 && (
                      <Button
                        isIconOnly
                        size="sm"
                        variant="ghost"
                        aria-label={t.habit.removeCounter+" "+(index+1)}
                        className="h-8 w-8 text-danger/70 hover:text-danger hover:bg-danger/10 shrink-0 rounded-lg"
                        onPress={() => handleRemoveCounter(c.id)}
                      >
                        <Trash2 size={14} />
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="self-start text-xs h-8 rounded-xl glass-btn"
                onPress={handleAddCounter}
              >
                <Plus size={13} className="mr-1" />
                {t.habit.addCounter}
              </Button>
            </div>
          )}
        </div>
      )}

      <details className="rounded-xl border border-border p-3">
        <summary className="cursor-pointer text-sm font-medium">{lang==="es"?"Opciones avanzadas":"Advanced options"}</summary>
        {allowZero && (!initial || copy) && <label className="mt-3 block text-sm">{lang==="es"?"Fecha inicial (por defecto hoy)":"Start date (defaults to today)"}
          <input type="date" name="initial_day" min="1900-01-01" className="ml-2 rounded-lg border border-border p-2" />
        </label>}
        {allowZero && tracking==="count" && <label className="mt-3 block text-sm">{lang==="es"?"Incremento":"Increment"}
          <input type="number" name="increment_by" min={1} max={1000000} defaultValue={initial?.increment_by ?? 1} className="ml-2 w-24 rounded-lg border border-border p-2" />
        </label>}
        {initial && <label className="my-3 flex gap-2 text-sm"><input type="checkbox" checked={copy} onChange={e=>setCopy(e.target.checked)}/>
          {lang==="es"?"Guardar como hábito nuevo":"Save as a new habit"}</label>}
        {!allowZero && <SearchableSelect
          label={t.habit.next}
          placeholder={t.habit.none}
          emptyLabel={t.habit.none}
          searchPlaceholder={t.habit.next}
          options={nextHabitOptions}
          value={nextHabitId}
          onChange={(val) => setNextHabitId(val)}
          allowClear={true}
        />}
        <input type="hidden" name="next_habit_id" value={nextHabitId || ""} />
      </details>
      {title && <p className="flex items-center gap-2 break-all text-sm"><span className="size-3 shrink-0 rounded-full" style={{backgroundColor:shownColor}}/>{title} · {days.map(d=>dayLabels[d-1]).join(" ")}</p>}

      {error && <p aria-live="polite" className="text-xs text-danger">{error}</p>}

      <div className="flex justify-end pt-4 pb-1">
        <Button
          variant="primary"
          type="submit"
          isDisabled={pending || days.length === 0}
          className="rounded-xl px-6 shadow-xs font-semibold"
        >
          {pending ? (
            <span className="flex items-center gap-2"><Spinner size="sm" color="current" />{t.habit.saving}</span>
          ) : initial && !copy ? t.habit.update : t.habit.create}
        </Button>
      </div>
    </form>
  );
}
