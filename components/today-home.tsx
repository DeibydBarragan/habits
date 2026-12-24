"use client";

import { Check, ChevronDown, GripVertical, Undo2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, ProgressBar } from "@heroui/react";
import { habitDay } from "@/lib/domain/daily";
import type { Habit, HabitLog } from "@/lib/types";
import type { useLang } from "@/components/language";

type Chain = { id: string; name: string; habits: Habit[]; done: number; next?: Habit; time?: string | null };

export function TodayHome({
  prefs,
  habits,
  chains,
  featuredChain,
  autoExpandChainId,
  completedCount,
  selectedDate,
  today,
  lang,
  t,
  getLog,
  isSaving,
  onOpenChain,
  onMoveChain,
  onMarkDone,
  onBump,
  onUnmark,
  canUndo,
  onUndo,
}: {
  prefs?: import("@/lib/personal").Preferences;
  habits: Habit[];
  chains: Chain[];
  featuredChain?: Chain;
  autoExpandChainId?: string | null;
  completedCount: number;
  selectedDate: string;
  today: string;
  lang: string;
  t: ReturnType<typeof useLang>["t"];
  getLog: (habitId: string) => HabitLog | undefined;
  isSaving: (habitId: string) => boolean;
  onOpenChain: (habitId: string, chainId?: string) => void;
  onMoveChain: (chainId: string, targetChainId: string) => void;
  onMarkDone: (habit: Habit) => void;
  onBump: (habit: Habit) => void;
  onUnmark: (habitId: string) => void;
  canUndo: boolean;
  onUndo: () => void;
}) {
  const chainHabitIds = new Set(chains.flatMap((chain) => chain.habits.map((habit) => habit.id)));
  const [hideDone, setHideDone] = useState(false);
  const singles = habits.filter(
    (habit) => !chainHabitIds.has(habit.id) && (!hideDone || !isHabitDone(habit)),
  );
  const dragRef = useRef<{
    chainId: string;
    pointerId: number;
    startX: number;
    startY: number;
    active: boolean;
  } | null>(null);
  const [draggingChainId, setDraggingChainId] = useState<string | null>(null);
  const [dropChainId, setDropChainId] = useState<string | null>(null);
  const [expandedChainId, setExpandedChainId] = useState<string | null>(featuredChain?.id ?? null);
  useEffect(() => {
    if (autoExpandChainId && chains.some((chain) => chain.id === autoExpandChainId)) {
      // The runner reports completion through props; reflect it in the accordion selection.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setExpandedChainId(autoExpandChainId);
    }
  }, [autoExpandChainId, chains]);
  const beginDrag = (event: React.PointerEvent<HTMLSpanElement>, chainId: string) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      chainId,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      active: false,
    };
  };
  const moveDrag = (event: React.PointerEvent<HTMLSpanElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.active && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 6) {
      drag.active = true;
      setDraggingChainId(drag.chainId);
    }
    if (!drag.active) return;
    const target =
      document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-chain-id]")
        ?.dataset.chainId ?? null;
    setDropChainId(target);
  };
  const endDrag = (event: React.PointerEvent<HTMLSpanElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.active) {
      const target = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>("[data-chain-id]")?.dataset.chainId;
      if (target && target !== drag.chainId) onMoveChain(drag.chainId, target);
    }
    dragRef.current = null;
    setDraggingChainId(null);
    setDropChainId(null);
  };
  const cancelDrag = (event: React.PointerEvent<HTMLSpanElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDraggingChainId(null);
    setDropChainId(null);
  };
  const moveChainWithKeyboard = (event: React.KeyboardEvent<HTMLSpanElement>, chainId: string) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const index = chains.findIndex((chain) => chain.id === chainId);
    const target = chains[index + (event.key === "ArrowUp" ? -1 : 1)];
    if (target) onMoveChain(chainId, target.id);
  };
  function isHabitDone(h: Habit) {
    return habitDay(h, selectedDate, today, getLog(h.id)) === "done";
  }
  const dateLabel = new Intl.DateTimeFormat(lang === "es" ? "es-ES" : "en-US", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date(`${selectedDate}T12:00:00`));

  const routines = (
    <>
      {" "}
      {chains.length > 0 && (
        <div className="flex flex-col gap-2" aria-label={t.today.chainsTitle}>
          {chains
            .filter((c) => !hideDone || c.next)
            .map((chain) => {
              const expanded = expandedChainId === chain.id;
              const isFeatured = chain.id === featuredChain?.id;
              return (
                <section
                  key={chain.id}
                  data-chain-id={chain.id}
                  className={`rounded-2xl transition-[opacity,transform,outline-color,background-color] duration-150 ${expanded || isFeatured ? "bg-surface" : "bg-surface/50"} ${expanded ? "p-5 sm:p-6" : "px-4 py-3"} ${draggingChainId === chain.id ? "scale-[0.99] opacity-55" : ""} ${dropChainId === chain.id && draggingChainId !== chain.id ? "outline outline-2 outline-offset-2 outline-primary" : ""}`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      role="button"
                      tabIndex={0}
                      aria-label={`${t.today.dragChain} ${chain.name}`}
                      onKeyDown={(event) => moveChainWithKeyboard(event, chain.id)}
                      onPointerDown={(event) => beginDrag(event, chain.id)}
                      onPointerMove={moveDrag}
                      onPointerUp={endDrag}
                      onPointerCancel={cancelDrag}
                      className="cursor-grab touch-none select-none text-muted active:cursor-grabbing"
                    >
                      <GripVertical size={18} />
                    </span>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={`chain-content-${chain.id}`}
                      onClick={() => setExpandedChainId(expanded ? null : chain.id)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-3 py-1 text-left"
                    >
                      <span className="truncate font-semibold">{chain.name}</span>
                      <span className="flex shrink-0 items-center gap-2 text-sm text-muted">
                        {chain.done}/{chain.habits.length}
                        <ChevronDown
                          size={16}
                          className={`transition-transform duration-150 ${expanded ? "rotate-180" : ""}`}
                        />
                      </span>
                    </button>
                  </div>
                  <div className="mt-3 flex gap-2" aria-hidden="true">
                    {chain.habits.map((habit) => (
                      <span
                        key={habit.id}
                        className={`h-1.5 flex-1 rounded-full ${isHabitDone(habit) ? "bg-success" : "bg-default"}`}
                      />
                    ))}
                  </div>
                  {expanded && (
                    <div id={`chain-content-${chain.id}`} className="mt-4">
                      <ol className="divide-y divide-border">
                        {chain.habits.map((habit, index) => {
                          const done = isHabitDone(habit);
                          if (hideDone && done) return null;
                          return (
                            <li key={habit.id} className="flex items-center gap-3 py-2.5 text-sm">
                              {done ? (
                                <button
                                  type="button"
                                  aria-label={`${t.reports.clear} ${habit.name}`}
                                  onClick={() => onUnmark(habit.id)}
                                  disabled={isSaving(habit.id)}
                                  className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-success text-white transition-colors hover:bg-danger disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <Check size={14} />
                                </button>
                              ) : (
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border text-muted">
                                  {index + 1}
                                </span>
                              )}
                              <button
                                type="button"
                                className={done ? "text-muted line-through" : "font-medium"}
                                onClick={() => onOpenChain(habit.id, chain.id)}
                              >
                                {habit.name}
                              </button>
                            </li>
                          );
                        })}
                      </ol>
                      <div className="mt-4 flex items-center justify-between gap-3">
                        {chain.next ? (
                          <p className="min-w-0 truncate text-sm text-muted">
                            {t.today.nextStep} ·{" "}
                            <span className="font-medium text-foreground">{chain.next.name}</span>
                          </p>
                        ) : (
                          <p className="text-sm font-medium text-success">{t.views.chainCompleted}</p>
                        )}
                        {chain.next && (
                          <Button
                            size="sm"
                            variant="primary"
                            onPress={() => onOpenChain(chain.next!.id, chain.id)}
                          >
                            {chain.done ? t.today.continueChain : t.today.startChain}
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
        </div>
      )}
    </>
  );
  const individual = (
    <>
      {" "}
      {singles.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold">{t.today.singlesTitle}</h3>
          <div className="divide-y divide-border">
            {singles.map((habit) => {
              const log = getLog(habit.id);
              const saving = isSaving(habit.id);
              const done = isHabitDone(habit);
              const hasMany = (habit.counters?.length ?? 0) > 1;
              const first = habit.counters?.[0];
              const value = first ? log?.counts?.[first.id] : log?.count;
              return (
                <div key={habit.id} className="flex items-center gap-3 py-3">
                  {done ? (
                    <button
                      type="button"
                      aria-label={`${t.reports.clear} ${habit.name}`}
                      onClick={() => onUnmark(habit.id)}
                      disabled={saving}
                      className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-success text-white transition-colors hover:bg-danger disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Check size={15} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={habit.name}
                      onClick={() => onOpenChain(habit.id)}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenChain(habit.id)}
                    className="flex min-w-0 flex-1 items-center text-left"
                  >
                    <span className="min-w-0">
                      <span className={`block truncate font-medium ${done ? "text-muted" : ""}`}>
                        {habit.name}
                      </span>
                      {habit.tracking_mode === "count" && (
                        <span className="text-xs text-muted">
                          {hasMany ? (
                            habit.counters
                              ?.map(
                                (c) =>
                                  c.name +
                                  " " +
                                  (log?.counts?.[c.id] ?? "–") +
                                  "/" +
                                  c.target_count +
                                  " " +
                                  (c.unit ?? ""),
                              )
                              .join(" · ")
                          ) : (
                            <>
                              {value ?? "–"} / {first?.target_count ?? habit.target_count}{" "}
                              {first?.unit ?? habit.unit ?? ""}
                            </>
                          )}
                          {log?.partial && selectedDate === today && <> · {t.reports.progress}</>}
                        </span>
                      )}
                    </span>
                  </button>
                  {habit.tracking_mode === "count" ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onPress={() => (hasMany ? onOpenChain(habit.id) : onBump(habit))}
                      isDisabled={saving}
                    >
                      {hasMany ? t.today.open : "+" + (habit.increment_by ?? 1)}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant={done ? "secondary" : "primary"}
                      onPress={() => onMarkDone(habit)}
                      isDisabled={saving}
                    >
                      {done ? t.today.done : t.habit.completeGoal}
                    </Button>
                  )}
                  {log && (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={t.reports.clear}
                      onPress={() => onUnmark(habit.id)}
                      isDisabled={saving}
                    >
                      <Undo2 size={15} />
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8">
      <header>
        <p className="text-sm text-muted">{dateLabel}</p>
        <div className="mt-2 flex items-baseline justify-between gap-4">
          <h2 className="text-2xl font-semibold tracking-tight">
            {selectedDate === today ? t.today.title : t.reports.editDay}
          </h2>
          <p className="text-sm tabular-nums text-muted" aria-live="polite">
            {completedCount} / {habits.length}{" "}
            {selectedDate === today ? t.today.completedToday : t.today.done}
          </p>
        </div>
        {canUndo && (
          <Button size="sm" variant="ghost" className="mt-2" onPress={onUndo}>
            {t.today.undo}
          </Button>
        )}
        <ProgressBar
          aria-label={t.today.title}
          value={habits.length ? (completedCount / habits.length) * 100 : 0}
          className="mt-3"
        >
          <ProgressBar.Track>
            <ProgressBar.Fill />
          </ProgressBar.Track>
        </ProgressBar>
        <div className="mt-3 flex items-center justify-between gap-3 text-sm">
          <label className="flex min-h-10 items-center gap-2">
            <input
              type="checkbox"
              checked={hideDone}
              onChange={(e) => setHideDone(e.target.checked)}
              className="size-4 accent-emerald-600"
            />
            {lang === "es" ? "Ocultar completados" : "Hide completed"}
          </label>
          <a href="/habitos?nuevo=1" className="font-semibold text-accent">
            + {t.habit.new}
          </a>
        </div>
        {habits.length > 0 && completedCount === habits.length && (
          <p role="status" className="mt-3 rounded-xl bg-success/10 p-4 font-semibold">
            {lang === "es" ? "¡Día completo!" : "Day complete!"} · {completedCount}/{habits.length}
          </p>
        )}
        {prefs?.shortcuts && (
          <nav
            className="mt-2 flex flex-wrap gap-3 text-sm font-semibold text-accent"
            aria-label={lang === "es" ? "Accesos rápidos" : "Quick links"}
          >
            <a href="/habitos?rutina=1">{lang === "es" ? "Nueva rutina" : "New routine"}</a>
            <a href="/informes?range=7">{lang === "es" ? "Últimos 7 días" : "Last 7 days"}</a>
            <a href="/ajustes">{t.nav.settings}</a>
          </nav>
        )}
      </header>

      {prefs?.singlesFirst ? (
        <>
          {individual}
          {routines}
        </>
      ) : (
        <>
          {routines}
          {individual}
        </>
      )}
      {selectedDate === today &&
        habits.length > 0 &&
        !habits.some((h) => isSaving(h.id)) &&
        completedCount === habits.length && (
          <p className="rounded-xl bg-success/10 px-4 py-3 text-sm font-medium text-success" role="status">
            {t.today.completedAll}
          </p>
        )}
      {habits.length === 0 && (
        <div className="py-12 text-center">
          <p className="font-medium">{selectedDate === today ? t.today.emptyTitle : t.today.emptyDayTitle}</p>
          <p className="mt-1 text-sm text-muted">
            {selectedDate === today ? t.today.emptySub : t.today.emptyDaySub}
          </p>
        </div>
      )}
    </div>
  );
}
