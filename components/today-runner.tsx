"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useJournal, useLocalDay } from "./use-journal";
import { JournalNotice } from "./journal-notice";
import { goalReached, habitDay, chainStart } from "@/lib/domain/daily";
import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { Button, Modal, toast, useOverlayState } from "@heroui/react";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Minus, Plus, RotateCcw, SkipForward } from "lucide-react";
import { useLang } from "@/components/language";
import { CategoryIcon } from "@/components/category-icon";
import { TodayHome } from "@/components/today-home";
import { AppTooltip } from "@/components/app-tooltip";
import { type Habit, type HabitCategory, type HabitLog, isHabitActiveOn, shiftDate, isISODate } from "@/lib/types";
import { buildHabitChains } from "@/lib/chains";

type Props = {
  habits?: Habit[];
  allHabits?: Habit[];
  categories: HabitCategory[];
  logsByHabit: Map<string, Map<string, HabitLog>>;
  today: string;
  timeZone?: string;
  initialDate?: string | null;
  startId?: string | null;
};

const EMPTY_HABITS: Habit[] = [];
const CHAIN_ORDER_KEY = "habits:chain-order";

function getChainOrderSnapshot() {
  try {
    return localStorage.getItem(CHAIN_ORDER_KEY) ?? "";
  } catch {
    return "";
  }
}

function subscribeToChainOrder(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("habits-chain-order", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("habits-chain-order", callback);
  };
}

function formatDisplayDate(dateISO: string, todayISO: string, lang: string, t: ReturnType<typeof useLang>["t"]): string {
  if (!dateISO) return "";
  const d = new Date(dateISO + "T12:00:00");
  const locale = lang === "es" ? "es-ES" : "en-US";

  if (dateISO === todayISO) {
    const formatter = new Intl.DateTimeFormat(locale, {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
    const formatted = formatter.format(d);
    return `${t.today.title} (${formatted})`;
  }

  const yesterdayISO = shiftDate(todayISO, -1);
  if (dateISO === yesterdayISO) {
    const formatter = new Intl.DateTimeFormat(locale, {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
    const formatted = formatter.format(d);
    return `${t.today.yesterday ?? (lang === "es" ? "Ayer" : "Yesterday")} (${formatted})`;
  }

  const todayYear = new Date(todayISO + "T12:00:00").getFullYear();
  const showYear = d.getFullYear() !== todayYear;
  const formatter = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: showYear ? "numeric" : undefined,
  });
  const formatted = formatter.format(d);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function TodayRunner(props: Props) {
  const today = useLocalDay(props.today, props.timeZone);
  const owner = (props.allHabits ?? props.habits)?.[0]?.user_id ?? "";
  return <TodayNavigation key={owner + today} {...props} today={today}
    initialDate={props.initialDate === props.today ? today : props.initialDate}
    startId={today === props.today ? props.startId : null} />;
}

function TodayNavigation(props: Props) {
  const { today, initialDate } = props;
  const [selectedDate, setDate] = useState(() =>
    isISODate(initialDate) && initialDate <= today ? initialDate : today);
  useEffect(() => {
    const onPop = () => {
      const date = new URLSearchParams(window.location.search).get("fecha");
      setDate(isISODate(date) && date <= today ? date : today);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [today]);
  function handleSelectDate(date: string) {
    if (!isISODate(date) || date > today) return;
    setDate(date);
    window.history.replaceState(null, "", date === today ? "/hoy" : "/hoy?fecha=" + date);
  }
  return <TodaySession key={selectedDate} {...props} selectedDate={selectedDate}
    startId={selectedDate === initialDate ? props.startId : null} handleSelectDate={handleSelectDate} />;
}

function TodaySession({ habits, allHabits, categories, logsByHabit, today, selectedDate, startId, handleSelectDate }: Props & {
  selectedDate: string;
  handleSelectDate: (date: string) => void;
}) {
  const { lang, t } = useLang();
  const fullHabitsList = allHabits ?? habits ?? EMPTY_HABITS;
  const journal = useJournal(fullHabitsList[0]?.user_id ?? "", today, selectedDate.slice(0, 7), logsByHabit);
  const activeHabits = useMemo(() => fullHabitsList.filter(h => isHabitActiveOn(h, selectedDate)), [fullHabitsList, selectedDate]);
  const byId = useMemo(() => new Map(activeHabits.map(h => [h.id, h])), [activeHabits]);
  const start = startId && byId.has(startId) ? startId : null;
  const state = useOverlayState({ defaultOpen: !!start });
  const chainOrderSnapshot = useSyncExternalStore(subscribeToChainOrder, getChainOrderSnapshot, () => "");
  const dateInputRef = useRef<HTMLInputElement>(null);
  const [currentId, setCurrentId] = useState<string | null>(start);
  const [completedChainId, setCompletedChainId] = useState<string | null>(null);
  const [autoExpandChainId, setAutoExpandChainId] = useState<string | null>(null);

  const openDatePicker = useCallback(() => {
    if (dateInputRef.current) {
      if ("showPicker" in dateInputRef.current && typeof dateInputRef.current.showPicker === "function") {
        try {
          dateInputRef.current.showPicker();
          return;
        } catch {
          // fallback
        }
      }
      dateInputRef.current.focus();
      dateInputRef.current.click();
    }
  }, []);

  // Real-time drag tracking for preloaded 2-card stack emergence
  const bgDragX = useMotionValue(0);
  const bgScale1 = useTransform(bgDragX, [-240, 0, 240], [1, 0.95, 1]);
  const bgY1 = useTransform(bgDragX, [-240, 0, 240], [0, 10, 0]);
  const bgOpacity1 = useTransform(bgDragX, [-240, 0, 240], [1, 0.85, 1]);

  const bgScale2 = useTransform(bgDragX, [-240, 0, 240], [0.95, 0.90, 0.95]);
  const bgY2 = useTransform(bgDragX, [-240, 0, 240], [10, 20, 10]);
  const bgOpacity2 = useTransform(bgDragX, [-240, 0, 240], [0.85, 0.55, 0.85]);

  const activeIds = useMemo(() => new Set(byId.keys()), [byId]);
  const getLog = (id: string) => journal.logs.get(id)?.get(selectedDate);
  const done = (h: Habit) => habitDay(h, selectedDate, today, getLog(h.id)) === "done";
  const completedCount = activeHabits.filter(done).length;
  const chainProgress = useMemo(() => {
    const order = (() => {
      try {
        const parsed = JSON.parse(chainOrderSnapshot);
        return Array.isArray(parsed) ? parsed as string[] : [];
      } catch {
        return [];
      }
    })();
    const confirmed = (h: Habit) =>
      habitDay(h, selectedDate, today, journal.confirmed.get(h.id)?.get(selectedDate)) === "done";
    return buildHabitChains(fullHabitsList).filter(chain => selectedDate >= chainStart(chain.habits))
      .map(chain => ({ ...chain, habits: chain.habits.filter(h => activeIds.has(h.id)) }))
      .filter(chain => chain.habits.length > 0).map(chain => {
      const done = chain.habits.filter(confirmed).length;
      return { ...chain, done, next: chain.habits.find(h => !confirmed(h)) };
    }).sort((a, b) => {
      if (order.length) {
        const aIndex = order.indexOf(a.id);
        const bIndex = order.indexOf(b.id);
        if (aIndex !== bIndex) return (aIndex < 0 ? Number.MAX_SAFE_INTEGER : aIndex) - (bIndex < 0 ? Number.MAX_SAFE_INTEGER : bIndex);
      }
      if (!!a.time !== !!b.time) return a.time ? -1 : 1;
      return (a.time ?? "").localeCompare(b.time ?? "");
    });
  }, [fullHabitsList, activeIds, journal.confirmed, selectedDate, today, chainOrderSnapshot]);

  const featuredChain = chainProgress[0];

  const moveChain = useCallback((chainId: string, targetChainId: string) => {
    const ids = chainProgress.map((chain) => chain.id);
    const currentIndex = ids.indexOf(chainId);
    const targetIndex = ids.indexOf(targetChainId);
    if (currentIndex < 0 || targetIndex < 0 || targetIndex === currentIndex) return;
    ids.splice(currentIndex, 1);
    ids.splice(targetIndex, 0, chainId);
    try {
      localStorage.setItem(CHAIN_ORDER_KEY, JSON.stringify(ids));
      window.dispatchEvent(new Event("habits-chain-order"));
    } catch {
      toast.danger(t.errors.saveFail);
    }
  }, [chainProgress, t]);

  const current = currentId ? byId.get(currentId) : undefined;
  const cat = current ? categories.find(c => c.id === current.category_id) : undefined;
  const chain = chainProgress.find(item => item.habits.some(h => h.id === currentId));
  const index = chain?.habits.findIndex(h => h.id === currentId) ?? -1;
  const [nextHabit, nextNextHabit] = chain?.habits.slice(index + 1).filter(h => !done(h)) ?? [];
  const currentOptLog = current && getLog(current.id);
  const completedChainName = chainProgress.find(c => c.id === completedChainId && !c.next)?.name;
  const saving = !!journal.pending;

  function openChain(id: string) {
    if (saving || !byId.has(id)) return;
    bgDragX.set(0);
    setCompletedChainId(null);
    setCurrentId(id);
    state.open();
  }

  function advance(skipped = false) {
    bgDragX.set(0);
    if (nextHabit) {
      setCurrentId(nextHabit.id);
      return;
    }
    if (chain && !skipped && !chain.next) {
      setCompletedChainId(chain.id);
      const i = chainProgress.indexOf(chain);
      const next = [...chainProgress.slice(i + 1), ...chainProgress.slice(0, i)].find(c => c.next);
      if (next?.next) {
        setAutoExpandChainId(next.id);
        setCurrentId(next.next.id);
        return;
      }
    }
    setCurrentId(null);
    state.close();
  }

  function bump(delta: 1 | -1, counterId?: string) {
    if (current) void journal.save(current, selectedDate, { kind: "increment", delta, counterId });
  }
  async function dismiss(status: "done" | "missed") {
    if (!current || saving) return false;
    const saved = await journal.save(current, selectedDate, { kind: "mark", status });
    if (!saved) {
      state.close();
      bgDragX.set(0);
    }
    return saved;
  }

  return (
    <>
      {/* Top Bar: Date Navigator + Actions */}
      <div className="flex items-center justify-end gap-3">
        {/* Date Navigator Pill */}
        <div className="flex items-center gap-1 rounded-xl bg-surface px-1">
          {/* Prev day */}
          <AppTooltip content={t.today.prevDay}>
            <Button
              isIconOnly
              size="sm"
              variant="ghost"
              className="h-8 w-8 rounded-xl text-muted hover:text-foreground"
              aria-label={t.today.prevDay}
              onPress={() => handleSelectDate(shiftDate(selectedDate, -1))}
            >
              <ChevronLeft size={16} />
            </Button>
          </AppTooltip>

          {/* Center Date Button (opens date picker) */}
          <AppTooltip content={t.today.pickDate}>
            <button
              type="button"
              onClick={openDatePicker}
              className="flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-sm font-medium hover:bg-default transition-colors cursor-pointer select-none text-left"
              aria-label={t.today.pickDate}
            >
              <Calendar size={15} className={selectedDate === today ? "text-accent" : "text-amber-500"} />
              <span className="text-sm font-semibold tracking-tight">
                {formatDisplayDate(selectedDate, today, lang, t)}
              </span>
              <ChevronDown size={13} className="text-muted opacity-70" />
            </button>
          </AppTooltip>

          {/* Hidden Native Date Input */}
          <input
            ref={dateInputRef}
            type="date"
            max={today}
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) {
                handleSelectDate(e.target.value);
              }
            }}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
          />

          {/* Next day (disabled if selectedDate >= today) */}
          <AppTooltip content={selectedDate >= today ? "" : t.today.nextDay}>
            <Button
              isIconOnly
              size="sm"
              variant="ghost"
              className="h-8 w-8 rounded-xl text-muted hover:text-foreground disabled:opacity-30 disabled:pointer-events-none"
              aria-label={t.today.nextDay}
              isDisabled={selectedDate >= today}
              onPress={() => handleSelectDate(shiftDate(selectedDate, 1))}
            >
              <ChevronRight size={16} />
            </Button>
          </AppTooltip>
        </div>

        {/* Back to today */}
        <div className="flex items-center justify-between sm:justify-end gap-2">
          {selectedDate !== today && (
            <Button
              size="sm"
              variant="secondary"
              className="h-9 text-xs font-semibold gap-1.5 rounded-xl px-3 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 border border-amber-500/30 backdrop-blur-sm"
              onPress={() => handleSelectDate(today)}
            >
              <RotateCcw size={13} />
              <span>{t.today.goToToday}</span>
            </Button>
          )}

        </div>
      </div>

      {/* Notice Banner when viewing a past date */}
      {selectedDate !== today && <div className="flex items-center justify-between rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200"><span>{t.today.viewingPast} {formatDisplayDate(selectedDate, today, lang, t)}</span><Button size="sm" variant="secondary" onPress={() => handleSelectDate(today)}>{t.today.goToToday}</Button></div>}

      {/* Habits View: List or Chain */}
      <JournalNotice journal={journal} />
      {journal.state === "ready" && <TodayHome
        habits={activeHabits} chains={chainProgress} featuredChain={featuredChain}
        autoExpandChainId={autoExpandChainId} completedCount={completedCount}
        selectedDate={selectedDate} today={today} lang={lang} t={t}
        getLog={getLog} isSaving={() => saving} onOpenChain={openChain} onMoveChain={moveChain}
        onMarkDone={h => journal.save(h, selectedDate, { kind: "mark", status: "done" })}
        onBump={h => journal.save(h, selectedDate, { kind: "increment", delta: 1 })}
        onUnmark={id => journal.save(byId.get(id)!, selectedDate, { kind: "clear" })}
        canUndo={!!journal.undo && !saving} onUndo={() => journal.undo?.()} />}
      {completedChainName && <p key={completedChainName} className="mx-auto w-full max-w-2xl rounded-xl bg-success/10 px-4 py-3 text-sm font-medium text-success" role="status">{completedChainName} · {t.views.chainCompleted}</p>}

      {/* Fluid Flashcard Modal */}
      {journal.state === "ready" && <Modal state={state}>
        <Modal.Backdrop
          isDismissable={true}
          className="glass-backdrop habit-deck-backdrop overflow-x-hidden p-4 flex items-center justify-center"
        >
          <Modal.Container
            placement="center"
            scroll="outside"
            className="habit-deck-container w-full max-w-sm sm:max-w-md mx-auto !overflow-visible p-0"
          >
            <Modal.Dialog
              className="bg-transparent w-full max-w-sm sm:max-w-md mx-auto p-0 !overflow-visible border-none shadow-none ring-0 outline-none"
            >
              {() => current ? (
                <div className="flex flex-col gap-4 items-center w-full relative !overflow-visible">
                  {/* Card Stack container with CSS Grid locked alignment */}
                  <div
                    className="w-full relative !overflow-visible grid grid-cols-1 grid-rows-1 place-items-center"
                    style={{ overflow: "visible" }}
                  >
                    {/* 2nd Background Card (index 2, deepest in stack) */}
                    {nextNextHabit && (
                      <motion.div
                        key={`bg2-${nextNextHabit.id}`}
                        className="absolute inset-0 pointer-events-none select-none z-0" aria-hidden="true"
                        style={{
                          scale: bgScale2,
                          y: bgY2,
                          opacity: bgOpacity2,
                          zIndex: 1,
                        }}
                      >
                        <SwipeCardStatic />
                      </motion.div>
                    )}

                    {/* 1st Background Card (index 1, middle in stack) */}
                    {nextHabit && (
                      <motion.div
                        key={`bg1-${nextHabit.id}`}
                        className="absolute inset-0 pointer-events-none select-none z-10" aria-hidden="true"
                        style={{
                          scale: bgScale1,
                          y: bgY1,
                          opacity: bgOpacity1,
                          zIndex: 2,
                        }}
                      >
                        <SwipeCardStatic />
                      </motion.div>
                    )}

                    {/* Active Top Card (index 0, interactive) */}
                    <div className="col-start-1 row-start-1 w-full z-20 !overflow-visible" style={{ zIndex: 3 }}>
                      <SwipeCard
                        key={current.id}
                        current={current}
                        cat={cat}
                        localCount={currentOptLog?.count ?? null}
                        localCounts={currentOptLog?.counts ?? {}}
                        bump={bump}
                        onDragProgress={(ox) => bgDragX.set(ox)}
                        onDragCancel={() => {
                          animate(bgDragX, 0, { duration: 0.22, ease: [0.16, 1, 0.3, 1] });
                        }}
                        onStartDismiss={dismiss}
                        onDismissComplete={() => advance()}
                        onSkip={() => advance(true)}
                        canSkip={!!chain}
                        isSkipping={saving}
                        retry={journal.failedHabit === current.id ? journal.retry : undefined}
                      />
                    </div>
                  </div>

                </div>
              ) : null}
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>}
    </>
  );
}

function SwipeCard({
  current,
  cat,
  localCount,
  localCounts,
  bump,
  onDragProgress,
  onDragCancel,
  onStartDismiss,
  onDismissComplete,
  onSkip,
  canSkip,
  isSkipping,
  retry,
}: {
  current: Habit;
  cat?: HabitCategory;
  localCount: number | null;
  localCounts?: Record<string, number>;
  bump: (d: 1 | -1, counterId?: string) => void;
  onDragProgress?: (x: number) => void;
  onDragCancel?: () => void;
  onStartDismiss: (status: "done" | "missed") => Promise<boolean>;
  onDismissComplete?: () => void;
  onSkip?: () => void;
  canSkip?: boolean;
  isSkipping?: boolean;
  retry?: () => Promise<boolean>;
}) {
  const { t } = useLang();
  const [isDismissing, setIsDismissing] = useState(false);
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-260, 260], [-12, 12]);

  // The further away the card is moved, the more transparent it becomes until it disappears completely
  const cardOpacity = useTransform(x, [-260, -130, 0, 130, 260], [0, 0.5, 1, 0.5, 0]);

  // Stamps fade in as threshold approaches
  const opacityLeft = useTransform(x, [-40, -110], [0, 1]);
  const opacityRight = useTransform(x, [40, 110], [0, 1]);

  const afterDismiss = useRef(onDismissComplete);
  useEffect(() => { afterDismiss.current = onDismissComplete; }, [onDismissComplete]);
  const dismissCard = useCallback(async (dir: "left" | "right") => {
    if (isDismissing || isSkipping) return;
    setIsDismissing(true);
    if (!await onStartDismiss(dir === "right" ? "done" : "missed")) {
      setIsDismissing(false);
      x.set(0);
      return;
    }
    animate(x, dir === "right" ? 650 : -650, {
      duration: 0.22, ease: [0.32, 0.72, 0, 1],
      onComplete: () => afterDismiss.current?.(),
    });
  }, [isDismissing, isSkipping, onStartDismiss, x]);

  // Keyboard navigation
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isDismissing || isSkipping || e.repeat) return;
      if (e.key === "ArrowRight") {
        dismissCard("right");
      } else if (e.key === "ArrowLeft") {
        dismissCard("left");
      } else if (current.tracking_mode === "count" && (current.counters?.length ?? 0) <= 1 && e.key === "ArrowUp") {
        e.preventDefault();
        bump(1);
      } else if (current.tracking_mode === "count" && (current.counters?.length ?? 0) <= 1 && e.key === "ArrowDown") {
        e.preventDefault();
        bump(-1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isDismissing, isSkipping, dismissCard, bump, current]);

  return (
    <motion.div
      initial={false}
      style={{ x, rotate, opacity: cardOpacity }}
      drag={isDismissing || isSkipping ? false : "x"}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.65}
      dragTransition={{
        bounceStiffness: 500,
        bounceDamping: 28,
        power: 0.15,
      }}
      onDrag={(_, info) => {
        if (isDismissing) return;
        onDragProgress?.(info.offset.x);
      }}
      onDragEnd={(_, info) => {
        if (isDismissing) return;
        const { offset, velocity } = info;
        const SWIPE_THRESHOLD = 130;
        const FLICK_VELOCITY = 500;

        // Swiping right: must be past threshold without user pulling back, or intentional fast forward flick
        const isRightSwipe =
          (offset.x > SWIPE_THRESHOLD && velocity.x >= -60) ||
          (offset.x > 50 && velocity.x > FLICK_VELOCITY);

        // Swiping left: must be past threshold without user pulling back, or intentional fast forward flick
        const isLeftSwipe =
          (offset.x < -SWIPE_THRESHOLD && velocity.x <= 60) ||
          (offset.x < -50 && velocity.x < -FLICK_VELOCITY);

        if (isRightSwipe) {
          dismissCard("right");
        } else if (isLeftSwipe) {
          dismissCard("left");
        } else {
          onDragCancel?.();
        }
      }}
      className="relative flex w-full min-h-[280px] flex-col items-center justify-center gap-5 deck-card p-7 text-center select-none touch-none cursor-grab active:cursor-grabbing !overflow-visible"
    >
      {/* Sello HECHO / LIMPIO (Derecha) */}
      <motion.div
        style={{ opacity: opacityRight }}
        className="absolute right-5 top-5 rounded-xl border-2 border-success px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-success rotate-12 bg-success/15 pointer-events-none select-none z-20"
      >
        {current.type === "avoid" ? t.habit.clean : current.tracking_mode === "count" ? t.habit.completeGoal : t.habit.didIt}
      </motion.div>

      {/* Sello FALLADO / RECAÍ (Izquierda) */}
      <motion.div
        style={{ opacity: opacityLeft }}
        className="absolute left-5 top-5 rounded-xl border-2 border-danger px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-danger -rotate-12 bg-danger/15 pointer-events-none select-none z-20"
      >
        {current.type === "avoid" ? t.habit.relapsed : t.habit.failed}
      </motion.div>

      {/* Icono de categoría */}
      <span
        className="flex h-18 w-18 items-center justify-center rounded-2xl relative z-10 transition-transform shadow-xs"
        style={{
          backgroundColor: current.color + "30",
          color: current.color,
        }}
      >
        <CategoryIcon icon={cat?.icon ?? "other"} size={32} />
      </span>

      {/* Nombre del hábito */}
      <div className="flex flex-col gap-1 items-center relative z-10">
        <p className="text-xl font-semibold text-balance tracking-tight">{current.name}</p>
        {cat && (
          <p className="text-xs text-muted max-w-xs font-medium">
            {cat.name}
          </p>
        )}
      </div>

      {/* Contador con estilo frosted glass matching AppNav */}
      {current.tracking_mode === "count" && (
        current.counters && current.counters.length > 0 ? (
          <div
            className="flex flex-col gap-2 w-full max-w-xs relative z-30 pointer-events-auto"
            onPointerDown={(e) => e.stopPropagation()}
            aria-live="polite"
          >
            {current.counters.map((c) => {
              const subCount = localCounts?.[c.id] ?? 0;
              const isSubDone = localCounts?.[c.id] != null && goalReached(current, subCount, c.target_count);
              return (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-2xl glass-input"
                >
                  <div className="flex flex-col text-left min-w-0">
                    <span className="text-xs font-semibold truncate text-foreground">{c.name}</span>
                    <span className={`text-[11px] font-medium tabular-nums ${isSubDone ? "text-success" : "text-muted"}`}>
                      {localCounts?.[c.id] ?? "–"} / {c.target_count} {c.unit ?? ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      isIconOnly
                      size="sm"
                      variant="secondary"
                      aria-label={`-1 ${c.name}`}
                      className="h-7 w-7 rounded-xl active:scale-95 transition-transform"
                      isDisabled={isSkipping || isDismissing} onPress={() => bump(-1, c.id)}
                    >
                      <Minus size={13} />
                    </Button>
                    <Button
                      isIconOnly
                      size="sm"
                      variant="secondary"
                      aria-label={`+1 ${c.name}`}
                      className="h-7 w-7 rounded-xl active:scale-95 transition-transform"
                      isDisabled={isSkipping || isDismissing} onPress={() => bump(1, c.id)}
                    >
                      <Plus size={13} />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div
            className="flex items-center gap-3 py-1.5 px-3 rounded-2xl bg-background/40 border border-border/50 relative z-30 pointer-events-auto"
            onPointerDown={(e) => e.stopPropagation()}
            aria-live="polite"
          >
            <Button
              isIconOnly
              size="sm"
              variant="secondary"
              aria-label="-1"
              className="h-8 w-8 rounded-xl active:scale-95 transition-transform"
              isDisabled={isSkipping || isDismissing} onPress={() => bump(-1)}
            >
              <Minus size={15} />
            </Button>
            <span className="min-w-24 text-2xl font-bold tabular-nums">
              {localCount ?? "–"}{" "}
              <span className="text-sm font-normal text-muted">
                / {current.target_count} {current.unit ?? ""}
              </span>
            </span>
            <Button
              isIconOnly
              size="sm"
              variant="secondary"
              aria-label="+1"
              className="h-8 w-8 rounded-xl active:scale-95 transition-transform"
              isDisabled={isSkipping || isDismissing} onPress={() => bump(1)}
            >
              <Plus size={15} />
            </Button>
          </div>
        )
      )}

      {retry && <p role="alert" className="text-sm text-danger">
        {t.errors.saveFail} <button type="button" className="underline" onClick={() => void retry()}>{t.reports.retry}</button>
      </p>}
      <div className="flex gap-3" onPointerDown={e => e.stopPropagation()}>
        <Button variant="secondary" isDisabled={isDismissing || isSkipping} onPress={() => dismissCard("left")}>
          {t.today.missed}
        </Button>
        <Button variant="primary" isDisabled={isDismissing || isSkipping} onPress={() => dismissCard("right")}>
          {t.today.done}
        </Button>
      </div>
      {canSkip && <div className="relative z-30 mt-auto w-full border-t border-border/40 pt-2" onPointerDown={(event) => event.stopPropagation()}>
        <Button size="sm" variant="ghost" className="mx-auto flex min-h-9 w-fit gap-2 rounded-full px-4 text-xs font-medium text-muted hover:text-foreground" isDisabled={isDismissing || isSkipping} onPress={onSkip}><SkipForward size={14} />{t.today.skipHabit}</Button>
      </div>}
    </motion.div>
  );
}

function SwipeCardStatic() {
  return <div className="deck-card-back h-full w-full" />;
}
