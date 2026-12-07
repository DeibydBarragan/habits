"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { Button, Modal, toast, useOverlayState } from "@heroui/react";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Minus, Plus, RotateCcw, SkipForward } from "lucide-react";
import { useLang } from "@/components/language";
import { CategoryIcon } from "@/components/category-icon";
import { TodayHome } from "@/components/today-home";
import { AppTooltip } from "@/components/app-tooltip";
import { type Habit, type HabitCategory, type HabitLog, isHabitActiveOn, shiftDate, toLocalISODate } from "@/lib/types";
import { saveLog, bumpCount, clearLog, restoreLog } from "@/actions/logs";
import { buildHabitChains } from "@/lib/chains";

type Props = {
  habits?: Habit[];
  allHabits?: Habit[];
  categories: HabitCategory[];
  logsByHabit: Map<string, Map<string, HabitLog>>;
  today: string;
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

export function getEffectiveNextActiveHabit(
  habit: Habit,
  activeHabitIds: Set<string>,
  allById: Map<string, Habit>
): Habit | undefined {
  let curr = habit;
  const seen = new Set<string>([habit.id]);

  while (curr.next_habit_id && allById.has(curr.next_habit_id)) {
    const nextId = curr.next_habit_id;
    if (seen.has(nextId)) break;
    seen.add(nextId);

    if (activeHabitIds.has(nextId)) {
      return allById.get(nextId);
    }
    curr = allById.get(nextId)!;
  }

  return undefined;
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

export function TodayRunner({ habits, allHabits, categories, logsByHabit, today: initialToday, initialDate, startId }: Props) {
  const { lang, t } = useLang();
  const router = useRouter();
  const state = useOverlayState({ defaultOpen: !!startId });
  const chainOrderSnapshot = useSyncExternalStore(subscribeToChainOrder, getChainOrderSnapshot, () => "");

  // Revalidación de fondo con debounce: confirma optimista al instante y
  // sincroniza con servidor 8s después del último tap (evita refetch de
  // 180 días + re-render completo por cada guardado en móvil).
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleRefresh = useCallback(() => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => router.refresh(), 8000);
  }, [router]);
  useEffect(() => {
    return () => {
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, []);

  const [today, setToday] = useState(initialToday);

  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const currentToday = typeof window !== "undefined" ? toLocalISODate(new Date()) : initialToday;
    if (initialDate && /^\d{4}-\d{2}-\d{2}$/.test(initialDate) && initialDate <= currentToday) {
      return initialDate;
    }
    return currentToday;
  });

  useEffect(() => {
    const syncToday = () => {
      const browserToday = toLocalISODate(new Date());
      if (browserToday !== today) {
        setToday(browserToday);
        setSelectedDate((prev) => (prev === today || prev === initialToday ? browserToday : prev));
      }
    };
    syncToday();
    const interval = setInterval(syncToday, 30000);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        syncToday();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [today, initialToday]);

  const dateInputRef = useRef<HTMLInputElement>(null);
  const [queue, setQueue] = useState<string[]>(() => (startId ? [startId] : []));
  const [visitedIds, setVisitedIds] = useState<string[]>(() => (startId ? [startId] : []));
  const [savingHabitIds, setSavingHabitIds] = useState<Set<string>>(new Set());
  const [optimisticLogs, setOptimisticLogs] = useState<Map<string, HabitLog | null>>(new Map());
  const [customCounts, setCustomCounts] = useState<Record<string, number>>({});
  const [customSubCounts, setCustomSubCounts] = useState<Record<string, Record<string, number>>>({});
  const [runnerSequence, setRunnerSequence] = useState<string[]>([]);
  const [completedChainName, setCompletedChainName] = useState<string | null>(null);
  const [autoExpandChainId, setAutoExpandChainId] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<{
    habitId: string;
    previous: Pick<HabitLog, "status" | "count" | "counts"> | null;
  } | null>(null);

  const handleSelectDate = useCallback((newDate: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return;
    if (newDate > today) return;
    setSelectedDate(newDate);
    setCustomCounts({});
    setCustomSubCounts({});
    setOptimisticLogs(new Map());
    setLastAction(null);
    const url = newDate === today ? "/hoy" : `/hoy?fecha=${newDate}`;
    window.history.replaceState(null, "", url);
  }, [today]);

  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const f = params.get("fecha");
      if (f && /^\d{4}-\d{2}-\d{2}$/.test(f) && f <= today) {
        setSelectedDate(f);
      } else {
        setSelectedDate(today);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [today]);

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

  // Paginación progresiva de la lista Hoy (30 iniciales; cadenas usan su propio colapso)
  const savingHabitIdsRef = useRef(savingHabitIds);
  useEffect(() => {
    savingHabitIdsRef.current = savingHabitIds;
  }, [savingHabitIds]);

  // Clear optimistic entries once fresh server data arrives and habit is no longer actively saving
  useEffect(() => {
    setOptimisticLogs((prev) => {
      if (prev.size === 0) return prev;
      const next = new Map(prev);
      for (const id of Array.from(prev.keys())) {
        if (!savingHabitIdsRef.current.has(id)) {
          next.delete(id);
        }
      }
      return next;
    });
  }, [logsByHabit]);

  // Real-time drag tracking for preloaded 2-card stack emergence
  const bgDragX = useMotionValue(0);
  const bgScale1 = useTransform(bgDragX, [-240, 0, 240], [1, 0.95, 1]);
  const bgY1 = useTransform(bgDragX, [-240, 0, 240], [0, 10, 0]);
  const bgOpacity1 = useTransform(bgDragX, [-240, 0, 240], [1, 0.85, 1]);

  const bgScale2 = useTransform(bgDragX, [-240, 0, 240], [0.95, 0.90, 0.95]);
  const bgY2 = useTransform(bgDragX, [-240, 0, 240], [10, 20, 10]);
  const bgOpacity2 = useTransform(bgDragX, [-240, 0, 240], [0.85, 0.55, 0.85]);

  const fullHabitsList = allHabits ?? habits ?? EMPTY_HABITS;
  const allById = useMemo(() => new Map(fullHabitsList.map((h) => [h.id, h])), [fullHabitsList]);

  // Active habits for the currently selected date (schedule active or logged on that date)
  const activeHabits = useMemo(() => {
    return fullHabitsList.filter((h) => {
      const isActiveSchedule = isHabitActiveOn(h, selectedDate);
      const hasLogOnDate = optimisticLogs.get(h.id)?.date === selectedDate
        ? !!optimisticLogs.get(h.id)
        : !!logsByHabit.get(h.id)?.get(selectedDate);
      return isActiveSchedule || hasLogOnDate;
    });
  }, [fullHabitsList, selectedDate, optimisticLogs, logsByHabit]);

  const activeIds = useMemo(() => new Set(activeHabits.map((h) => h.id)), [activeHabits]);
  const byId = useMemo(() => new Map(activeHabits.map((h) => [h.id, h])), [activeHabits]);

  const completedCount = useMemo(() => {
    return activeHabits.filter((h) => {
      const l = optimisticLogs.has(h.id)
        ? optimisticLogs.get(h.id)
        : logsByHabit.get(h.id)?.get(selectedDate);
      if (!l) return false;
      if (l.status !== "done") return false;
      if (h.counters && h.counters.length > 0) {
        const counts = l.counts ?? {};
        return h.counters.every((c) => {
          const val = counts[c.id] ?? 0;
          return h.type === "avoid" ? val <= c.target_count : val >= c.target_count;
        });
      }
      return true;
    }).length;
  }, [activeHabits, optimisticLogs, logsByHabit, selectedDate]);

  const todayChains = useMemo(() => buildHabitChains(fullHabitsList).map((chain) => ({
    ...chain,
    habits: chain.habits.filter((habit) => activeIds.has(habit.id)),
  })).filter((chain) => chain.habits.length > 1), [fullHabitsList, activeIds]);

  const chainProgress = useMemo(() => {
    const order = (() => {
      try {
        const parsed = JSON.parse(chainOrderSnapshot);
        return Array.isArray(parsed) ? parsed as string[] : [];
      } catch {
        return [];
      }
    })();
    return todayChains.map((chain) => {
    const done = chain.habits.filter((habit) => {
      const log = optimisticLogs.has(habit.id) ? optimisticLogs.get(habit.id) : logsByHabit.get(habit.id)?.get(selectedDate);
      if (!log || log.status !== "done") return false;
      if (habit.counters?.length) return habit.counters.every((counter) => {
        const value = log.counts?.[counter.id] ?? 0;
        return habit.type === "avoid" ? value <= counter.target_count : value >= counter.target_count;
      });
      return true;
    }).length;
    return { ...chain, done, next: chain.habits.find((habit) => {
      const log = optimisticLogs.has(habit.id) ? optimisticLogs.get(habit.id) : logsByHabit.get(habit.id)?.get(selectedDate);
      if (!log || log.status !== "done") return true;
      return habit.counters?.some((counter) => {
        const value = log.counts?.[counter.id] ?? 0;
        return habit.type === "avoid" ? value > counter.target_count : value < counter.target_count;
      }) ?? false;
    }) };
    }).sort((a, b) => {
      if (order.length) {
        const aIndex = order.indexOf(a.id);
        const bIndex = order.indexOf(b.id);
        if (aIndex !== bIndex) return (aIndex < 0 ? Number.MAX_SAFE_INTEGER : aIndex) - (bIndex < 0 ? Number.MAX_SAFE_INTEGER : bIndex);
      }
      if (!!a.time !== !!b.time) return a.time ? -1 : 1;
      return (a.time ?? "").localeCompare(b.time ?? "");
    });
  }, [todayChains, optimisticLogs, logsByHabit, selectedDate, chainOrderSnapshot]);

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

  const openChain = useCallback((firstId: string) => {
    if (savingHabitIds.has(firstId)) return;
    bgDragX.set(0);
    setCompletedChainName(null);
    setVisitedIds([firstId]);
    setQueue([firstId]);
    const chain = todayChains.find((item) => item.habits.some((habit) => habit.id === firstId));
    const startIndex = chain?.habits.findIndex((habit) => habit.id === firstId) ?? 0;
    setRunnerSequence(chain ? chain.habits.slice(startIndex).map((habit) => habit.id) : [firstId]);
    state.open();
  }, [state, bgDragX, savingHabitIds, todayChains]);

  const currentId = queue[0];
  const current = currentId ? byId.get(currentId) : undefined;
  const cat = current ? categories.find((c) => c.id === current.category_id) : undefined;

  // Determine the next 2 habits for the stack (prioritize chained next_habit_id, then circular active list)
  const { nextHabit, nextNextHabit } = useMemo(() => {
    if (!current) return { nextHabit: undefined, nextNextHabit: undefined };

    const getNextAfter = (fromHabit: Habit, excludeIds: string[]): Habit | undefined => {
      const sequenceIndex = runnerSequence.indexOf(fromHabit.id);
      if (sequenceIndex !== -1) {
        for (const id of runnerSequence.slice(sequenceIndex + 1)) {
          if (!excludeIds.includes(id)) return byId.get(id);
        }
        return undefined;
      }
      // 1. Explicit chained next active habit (skipping any inactive habits in between)
      const nextActive = getEffectiveNextActiveHabit(fromHabit, activeIds, allById);
      if (nextActive && !excludeIds.includes(nextActive.id)) {
        return nextActive;
      }

      // 2. Otherwise, check next active habit in today's list
      const idx = activeHabits.findIndex((h) => h.id === fromHabit.id);
      if (idx !== -1) {
        for (let i = idx + 1; i < activeHabits.length; i++) {
          if (!excludeIds.includes(activeHabits[i].id)) return activeHabits[i];
        }
        for (let i = 0; i < idx; i++) {
          if (!excludeIds.includes(activeHabits[i].id)) return activeHabits[i];
        }
      }
      return undefined;
    };

    const next1 = getNextAfter(current, visitedIds);
    const next2 = next1 ? getNextAfter(next1, [...visitedIds, next1.id]) : undefined;

    return { nextHabit: next1, nextNextHabit: next2 };
  }, [current, visitedIds, activeHabits, activeIds, allById, runnerSequence, byId]);


  const currentOptLog = current
    ? (optimisticLogs.has(current.id)
        ? optimisticLogs.get(current.id)
        : logsByHabit.get(current.id)?.get(selectedDate))
    : undefined;
  const baseCount = currentOptLog?.count ?? 0;
  const localCount = current && customCounts[current.id] !== undefined ? customCounts[current.id] : baseCount;

  // Non-blocking background save that updates individual habit spinner in "Today"
  const performSave = useCallback(async (
    habitId: string,
    status: "done" | "missed",
    count?: number,
    counts?: Record<string, number>
  ) => {
    setSavingHabitIds((prev) => new Set(prev).add(habitId));

    const targetHabit = byId.get(habitId) || allById.get(habitId);
    const before = optimisticLogs.has(habitId)
      ? optimisticLogs.get(habitId)
      : logsByHabit.get(habitId)?.get(selectedDate);
    let effectiveCounts = counts;
    if (!effectiveCounts && targetHabit?.counters && targetHabit.counters.length > 0) {
      effectiveCounts = {};
      for (const c of targetHabit.counters) {
        effectiveCounts[c.id] = status === "done" ? c.target_count : 0;
      }
    }

    if (targetHabit) {
      setOptimisticLogs((prev) => {
        const next = new Map(prev);
        next.set(habitId, {
          id: prev.get(habitId)?.id ?? `opt-${habitId}-${Date.now()}`,
          user_id: targetHabit.user_id,
          habit_id: habitId,
          date: selectedDate,
          status,
          count: count ?? (targetHabit.tracking_mode === "count" ? (status === "done" ? (targetHabit.target_count ?? 1) : 0) : null),
          counts: effectiveCounts ?? {},
        });
        return next;
      });
    }

    try {
      const fd = new FormData();
      fd.set("date", selectedDate);
      fd.set("status", status);
      if (count !== undefined) fd.set("count", String(count));
      if (effectiveCounts) fd.set("counts", JSON.stringify(effectiveCounts));
      const res = await saveLog(habitId, fd);
      if (res?.error) {
        toast.danger(t.errors.saveFail);
        setOptimisticLogs((prev) => {
          const next = new Map(prev);
          next.delete(habitId);
          return next;
        });
        return false;
      } else if (targetHabit && res && typeof res === "object" && "status" in res) {
        // Confirma optimista con valor autoritativo del servidor (sin refresh inmediato)
        const r = res as { status?: "done" | "missed"; count?: number | null; counts?: Record<string, number> | null };
        setOptimisticLogs((prev) => {
          const prevEntry = prev.get(habitId);
          if (!prevEntry) return prev;
          const next = new Map(prev);
          next.set(habitId, {
            ...prevEntry,
            status: r.status ?? prevEntry.status,
            count: r.count ?? prevEntry.count,
            counts: (r.counts as Record<string, number>) ?? prevEntry.counts,
          });
          return next;
        });
        setLastAction({ habitId, previous: before ? { status: before.status, count: before.count, counts: before.counts ?? {} } : null });
        scheduleRefresh();
      } else {
        setLastAction({ habitId, previous: before ? { status: before.status, count: before.count, counts: before.counts ?? {} } : null });
        scheduleRefresh();
      }
      return true;
    } catch {
      toast.danger(t.errors.saveFail);
      setOptimisticLogs((prev) => {
        const next = new Map(prev);
        next.delete(habitId);
        return next;
      });
      return false;
    } finally {
      setSavingHabitIds((prev) => {
        const next = new Set(prev);
        next.delete(habitId);
        return next;
      });
    }
  }, [byId, allById, selectedDate, logsByHabit, optimisticLogs, t, scheduleRefresh]);

  // Coordinated fluid dismissal for the 3-card stack
  const handleStartDismiss = useCallback((status: "done" | "missed", count?: number) => {
    if (!current) return;
    const completedChain = status === "done" && !nextHabit && runnerSequence.length > 1
      ? todayChains.find((item) => item.habits.some((habit) => habit.id === current.id))
      : undefined;
    void performSave(current.id, status, count).then((saved) => {
      if (saved && completedChain) setCompletedChainName(completedChain.name);
    });
    const targetBg = status === "done" ? 240 : -240;
    animate(bgDragX, targetBg, {
      duration: 0.22,
      ease: [0.16, 1, 0.3, 1],
    });
  }, [current, nextHabit, runnerSequence, todayChains, performSave, bgDragX]);

  const handleDismissComplete = useCallback(() => {
    bgDragX.set(0);
    if (nextHabit) {
      setVisitedIds((prev) => [...prev, nextHabit.id]);
      setQueue([nextHabit.id]);
    } else {
      const completedChain = chainProgress.find((chain) => runnerSequence.some((id) => chain.habits.some((habit) => habit.id === id)));
      const completedIndex = completedChain ? chainProgress.findIndex((chain) => chain.id === completedChain.id) : -1;
      const orderedNextChains = completedIndex < 0
        ? []
        : [...chainProgress.slice(completedIndex + 1), ...chainProgress.slice(0, completedIndex)];
      const nextChain = orderedNextChains.find((chain) => chain.next);
      if (nextChain?.next) {
        const firstId = nextChain.next.id;
        const startIndex = nextChain.habits.findIndex((habit) => habit.id === firstId);
        setVisitedIds([firstId]);
        setQueue([firstId]);
        setRunnerSequence(nextChain.habits.slice(startIndex).map((habit) => habit.id));
        setAutoExpandChainId(nextChain.id);
      } else {
        setQueue([]);
        state.close();
      }
    }
  }, [nextHabit, state, bgDragX, chainProgress, runnerSequence]);

  const skipCurrentHabit = useCallback(async () => {
    if (!current || !nextHabit || savingHabitIds.has(current.id)) return;
    const saved = await performSave(current.id, "missed", localCount);
    if (!saved) return;
    setVisitedIds((prev) => [...prev, nextHabit.id]);
    setQueue([nextHabit.id]);
  }, [current, nextHabit, savingHabitIds, performSave, localCount]);

  const unmark = useCallback(async (habitId: string) => {
    const before = optimisticLogs.has(habitId)
      ? optimisticLogs.get(habitId)
      : logsByHabit.get(habitId)?.get(selectedDate);
    setSavingHabitIds((prev) => new Set(prev).add(habitId));
    setOptimisticLogs((prev) => {
      const next = new Map(prev);
      next.set(habitId, null);
      return next;
    });
    setCustomCounts((prev) => {
      const next = { ...prev };
      delete next[habitId];
      return next;
    });
    setCustomSubCounts((prev) => {
      const next = { ...prev };
      delete next[habitId];
      return next;
    });
    try {
      const res = await clearLog(habitId, selectedDate);
      if ((res as { error?: string })?.error) {
        toast.danger(t.errors.saveFail);
        setOptimisticLogs((prev) => {
          const next = new Map(prev);
          next.delete(habitId);
          return next;
        });
      } else {
        setLastAction({ habitId, previous: before ? { status: before.status, count: before.count, counts: before.counts ?? {} } : null });
        // Mantiene el null optimista (desmarcado) y sincroniza en fondo
        scheduleRefresh();
      }
    } catch {
      toast.danger(t.errors.saveFail);
      setOptimisticLogs((prev) => {
        const next = new Map(prev);
        next.delete(habitId);
        return next;
      });
    } finally {
      setSavingHabitIds((prev) => {
        const next = new Set(prev);
        next.delete(habitId);
        return next;
      });
    }
  }, [selectedDate, logsByHabit, optimisticLogs, t, scheduleRefresh]);

  const bumpHabit = useCallback(async (target: Habit, d: number, counterId?: string) => {
    const currentOpt = optimisticLogs.has(target.id)
      ? optimisticLogs.get(target.id)
      : logsByHabit.get(target.id)?.get(selectedDate);
    const before = currentOpt ? { status: currentOpt.status, count: currentOpt.count, counts: currentOpt.counts ?? {} } : null;

    let nextCount: number;
    const nextSubCounts: Record<string, number> = { ...(currentOpt?.counts ?? customSubCounts[target.id] ?? {}) };

    if (counterId) {
      const prevSub = nextSubCounts[counterId] ?? 0;
      nextSubCounts[counterId] = Math.max(0, prevSub + d);
      nextCount = Object.values(nextSubCounts).reduce((a, b) => a + (Number(b) || 0), 0);
      setCustomSubCounts((prev) => ({ ...prev, [target.id]: nextSubCounts }));
    } else {
      const prevCount = customCounts[target.id] !== undefined ? customCounts[target.id] : (currentOpt?.count ?? 0);
      nextCount = Math.max(0, prevCount + d);
      if (target.counters && target.counters.length > 0) {
        const firstId = target.counters[0].id;
        nextSubCounts[firstId] = Math.max(0, (nextSubCounts[firstId] ?? 0) + d);
        nextCount = Object.values(nextSubCounts).reduce((a, b) => a + (Number(b) || 0), 0);
        setCustomSubCounts((prev) => ({ ...prev, [target.id]: nextSubCounts }));
      }
    }
    setCustomCounts((prev) => ({ ...prev, [target.id]: nextCount }));

    let isDone = false;
    if (target.counters && target.counters.length > 0) {
      isDone = target.counters.every((c) => {
        const val = nextSubCounts[c.id] ?? 0;
        return target.type === "avoid" ? val <= c.target_count : val >= c.target_count;
      });
    } else {
      isDone = nextCount >= (target.target_count ?? 1);
    }

    setSavingHabitIds((prev) => new Set(prev).add(target.id));
    setOptimisticLogs((prev) => {
      const nextMap = new Map(prev);
      nextMap.set(target.id, {
        id: prev.get(target.id)?.id ?? `opt-${target.id}-${Date.now()}`,
        user_id: target.user_id,
        habit_id: target.id,
        date: selectedDate,
        status: isDone ? "done" : "missed",
        count: nextCount,
        counts: nextSubCounts,
      });
      return nextMap;
    });

    try {
      const res = await bumpCount(target.id, selectedDate, d, counterId);
      if ((res as { error?: string })?.error) {
        toast.danger(t.errors.saveFail);
      } else if (res && typeof res === "object" && "count" in res) {
        setLastAction({ habitId: target.id, previous: before });
        const r = res as { status?: "done" | "missed"; count?: number | null; counts?: Record<string, number> | null };
        setOptimisticLogs((prev) => {
          const prevEntry = prev.get(target.id);
          if (!prevEntry) return prev;
          const next = new Map(prev);
          next.set(target.id, {
            ...prevEntry,
            status: r.status ?? prevEntry.status,
            count: r.count ?? prevEntry.count,
            counts: (r.counts as Record<string, number>) ?? prevEntry.counts,
          });
          return next;
        });
        setCustomCounts((prev) => ({ ...prev, [target.id]: (r.count as number) ?? nextCount }));
        if (r.counts) setCustomSubCounts((prev) => ({ ...prev, [target.id]: r.counts as Record<string, number> }));
        scheduleRefresh();
      } else {
        setLastAction({ habitId: target.id, previous: before });
        scheduleRefresh();
      }
    } catch {
      toast.danger(t.errors.saveFail);
    } finally {
      setSavingHabitIds((prev) => {
        const next = new Set(prev);
        next.delete(target.id);
        return next;
      });
    }
  }, [optimisticLogs, logsByHabit, selectedDate, customCounts, customSubCounts, t, scheduleRefresh]);

  const undoLastAction = useCallback(async () => {
    if (!lastAction || savingHabitIds.has(lastAction.habitId)) return;
    const { habitId, previous } = lastAction;
    setSavingHabitIds((items) => new Set(items).add(habitId));
    setOptimisticLogs((items) => new Map(items).set(habitId, previous
      ? { id: `undo-${Date.now()}`, user_id: allById.get(habitId)?.user_id ?? "", habit_id: habitId, date: selectedDate, ...previous }
      : null));
    try {
      const result = await restoreLog(habitId, selectedDate, previous ? { ...previous, counts: previous.counts ?? {} } : null);
      if (result.error) {
        toast.danger(t.errors.saveFail);
        setOptimisticLogs((items) => { const next = new Map(items); next.delete(habitId); return next; });
      } else {
        setLastAction(null);
        setCustomCounts((items) => {
          const next = { ...items };
          if (previous?.count == null) delete next[habitId]; else next[habitId] = previous.count;
          return next;
        });
        setCustomSubCounts((items) => {
          const next = { ...items };
          if (!previous?.counts) delete next[habitId]; else next[habitId] = previous.counts;
          return next;
        });
        scheduleRefresh();
      }
    } catch {
      toast.danger(t.errors.saveFail);
      setOptimisticLogs((items) => { const next = new Map(items); next.delete(habitId); return next; });
    } finally {
      setSavingHabitIds((items) => { const next = new Set(items); next.delete(habitId); return next; });
    }
  }, [lastAction, savingHabitIds, allById, selectedDate, t, scheduleRefresh]);

  const bump = useCallback(async (d: number, counterId?: string) => {
    if (!current) return;
    await bumpHabit(current, d, counterId);
  }, [current, bumpHabit]);

  const markHabit = useCallback((target: Habit, status: "done" | "missed", count?: number) => {
    const value = target.tracking_mode === "count"
      ? (count !== undefined ? count : (status === "done" ? (target.target_count ?? 1) : 0))
      : undefined;
    performSave(target.id, status, value);
  }, [performSave]);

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
      <TodayHome habits={activeHabits} chains={chainProgress} featuredChain={featuredChain} autoExpandChainId={autoExpandChainId} completedCount={completedCount} selectedDate={selectedDate} today={today} lang={lang} t={t} getLog={(id) => optimisticLogs.has(id) ? optimisticLogs.get(id) ?? undefined : logsByHabit.get(id)?.get(selectedDate)} isSaving={(id) => savingHabitIds.has(id)} onOpenChain={openChain} onMoveChain={moveChain} onMarkDone={(habit) => markHabit(habit, "done")} onBump={(habit) => bumpHabit(habit, 1)} onUnmark={unmark} canUndo={!!lastAction && selectedDate === today} onUndo={undoLastAction} />
      {completedChainName && <p key={completedChainName} className="mx-auto w-full max-w-2xl rounded-xl bg-success/10 px-4 py-3 text-sm font-medium text-success" role="status">{completedChainName} · {t.views.chainCompleted}</p>}

      {/* Fluid Flashcard Modal */}
      <Modal state={state}>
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
                        localCount={localCount}
                        localCounts={currentOptLog?.counts ?? customSubCounts[current.id] ?? {}}
                        bump={bump}
                        onDragProgress={(ox) => bgDragX.set(ox)}
                        onDragCancel={() => {
                          animate(bgDragX, 0, { duration: 0.22, ease: [0.16, 1, 0.3, 1] });
                        }}
                        onStartDismiss={handleStartDismiss}
                        onDismissComplete={handleDismissComplete}
                        onSkip={skipCurrentHabit}
                        canSkip={!!nextHabit}
                        isSkipping={savingHabitIds.has(current.id)}
                      />
                    </div>
                  </div>

                </div>
              ) : null}
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>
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
}: {
  current: Habit;
  cat?: HabitCategory;
  localCount: number;
  localCounts?: Record<string, number>;
  bump: (d: number, counterId?: string) => void;
  onDragProgress?: (x: number) => void;
  onDragCancel?: () => void;
  onStartDismiss?: (status: "done" | "missed", count?: number) => void;
  onDismissComplete?: () => void;
  onSkip?: () => void;
  canSkip?: boolean;
  isSkipping?: boolean;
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

  const dismissCard = useCallback(
    (dir: "left" | "right") => {
      if (isDismissing) return;
      setIsDismissing(true);

      const status = dir === "right" ? "done" : "missed";
      const value =
        current.tracking_mode === "count"
          ? status === "done"
            ? (current.target_count ?? 1)
            : localCount
          : undefined;

      onStartDismiss?.(status, value);

      const targetX = dir === "right" ? 650 : -650;
      animate(x, targetX, {
        duration: 0.22,
        ease: [0.32, 0.72, 0, 1],
        onComplete: () => {
          onDismissComplete?.();
        },
      });
    },
    [isDismissing, current, localCount, onStartDismiss, x, onDismissComplete]
  );

  // Keyboard navigation
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isDismissing) return;
      if (e.key === "ArrowRight") {
        dismissCard("right");
      } else if (e.key === "ArrowLeft") {
        dismissCard("left");
      } else if (current.tracking_mode === "count" && e.key === "ArrowUp") {
        e.preventDefault();
        bump(1);
      } else if (current.tracking_mode === "count" && e.key === "ArrowDown") {
        e.preventDefault();
        bump(-1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isDismissing, dismissCard, bump, current.tracking_mode]);

  return (
    <motion.div
      initial={false}
      style={{ x, rotate, opacity: cardOpacity }}
      drag={isDismissing ? false : "x"}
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
              const isSubDone = current.type === "avoid" ? subCount <= c.target_count : subCount >= c.target_count;
              return (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-2xl glass-input"
                >
                  <div className="flex flex-col text-left min-w-0">
                    <span className="text-xs font-semibold truncate text-foreground">{c.name}</span>
                    <span className={`text-[11px] font-medium tabular-nums ${isSubDone ? "text-success" : "text-muted"}`}>
                      {subCount} / {c.target_count} {c.unit ?? ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      isIconOnly
                      size="sm"
                      variant="secondary"
                      aria-label={`-1 ${c.name}`}
                      className="h-7 w-7 rounded-xl active:scale-95 transition-transform"
                      onPress={() => bump(-1, c.id)}
                    >
                      <Minus size={13} />
                    </Button>
                    <Button
                      isIconOnly
                      size="sm"
                      variant="secondary"
                      aria-label={`+1 ${c.name}`}
                      className="h-7 w-7 rounded-xl active:scale-95 transition-transform"
                      onPress={() => bump(1, c.id)}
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
              onPress={() => bump(-1)}
            >
              <Minus size={15} />
            </Button>
            <span className="min-w-24 text-2xl font-bold tabular-nums">
              {localCount}{" "}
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
              onPress={() => bump(1)}
            >
              <Plus size={15} />
            </Button>
          </div>
        )
      )}

      {canSkip && <div className="relative z-30 mt-auto w-full border-t border-border/40 pt-2" onPointerDown={(event) => event.stopPropagation()}>
        <Button size="sm" variant="ghost" className="mx-auto flex min-h-9 w-fit gap-2 rounded-full px-4 text-xs font-medium text-muted hover:text-foreground" isDisabled={isDismissing || isSkipping} onPress={onSkip}><SkipForward size={14} />{t.today.skipHabit}</Button>
      </div>}
    </motion.div>
  );
}

function SwipeCardStatic() {
  return <div className="deck-card-back h-full w-full" />;
}
