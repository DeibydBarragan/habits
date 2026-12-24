"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useMotionValue } from "framer-motion";
import { Button, Modal, toast, useOverlayState } from "@heroui/react";
import {GuidedClock,BreakClock} from "./guided-clock";
import {ScheduleNotices} from "./schedule-notices";
import {paused} from "@/lib/domain/plans";
import {OfflineStatus} from "./offline-status";
import { DateNavigator } from "./today-date-navigator";
import { CardQueue } from "./today-card-queue";
import { useJournal, useLocalDay } from "./use-journal";
import { JournalNotice } from "./journal-notice";
import { habitDay, chainStart } from "@/lib/domain/daily";
import { useLang } from "@/components/language";
import { TodayHome } from "@/components/today-home";
import { type Routine, habitAt, type Habit, type HabitCategory, type HabitLog, isHabitActiveOn, isISODate } from "@/lib/types";
import { minuteOfDay, moveVisible } from "@/lib/routine-order";
import { buildHabitChains } from "@/lib/chains";

type Props = {
  prefs?:import("@/lib/personal").Preferences;
  scoped?:boolean;
  habits?: Habit[];
  allHabits?: Habit[];
  categories: HabitCategory[];
  logsByHabit: Map<string, Map<string, HabitLog>>;
  today: string;
  routines?: Routine[];
  timeZone?: string;
  initialDate?: string | null;
  startId?: string | null;
};

const EMPTY_HABITS: Habit[] = [];
const CHAIN_ORDER_KEY = "habits:chain-order";

function getChainOrderSnapshot(key: string) {
  try {
    return localStorage.getItem(key) ?? "";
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

export function TodayRunner(props: Props) {
  const today = useLocalDay(props.today, props.timeZone, !!props.routines);
  const owner = (props.allHabits ?? props.habits)?.[0]?.user_id ?? "";
  return <TodayNavigation key={owner + today} {...props} today={today}
    initialDate={props.initialDate === props.today ? today : props.initialDate}
    startId={today === props.today ? props.startId : null} />;
}

function TodayNavigation(props: Props) {
  const router=useRouter();
  const { today, initialDate } = props;
  const [selectedDate, setDate] = useState(() =>
    isISODate(initialDate) && initialDate <= today ? initialDate : today);
  useEffect(() => {
    if(props.scoped)return;
    const onPop = () => {
      const date = new URLSearchParams(window.location.search).get("fecha");
      setDate(isISODate(date) && date <= today ? date : today);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [today,props.scoped]);
  function handleSelectDate(date: string) {
    if (!isISODate(date) || date > today) return;
    if(props.scoped)return router.replace(date===today?"/hoy":"/hoy?fecha="+date,{scroll:false});
    setDate(date);
    window.history.replaceState(null, "", date === today ? "/hoy" : "/hoy?fecha=" + date);
  }
  return <TodaySession key={selectedDate} {...props} selectedDate={selectedDate}
    startId={selectedDate === initialDate ? props.startId : null} handleSelectDate={handleSelectDate} />;
}

function TodaySession({ prefs,scoped,timeZone,routines, habits, allHabits, categories, logsByHabit, today, selectedDate, startId, handleSelectDate }: Props & {
  selectedDate: string;
  handleSelectDate: (date: string) => void;
}) {
  const { lang, t } = useLang();
  const fullHabitsList = allHabits ?? habits ?? EMPTY_HABITS;
  const journal = useJournal(fullHabitsList[0]?.user_id ?? "", today, selectedDate.slice(0, 7), logsByHabit,scoped);
  const activeHabits = useMemo(() => fullHabitsList.filter(h => isHabitActiveOn(h, selectedDate)).map(h => habitAt(h, selectedDate)), [fullHabitsList, selectedDate]);
  const byId = useMemo(() => new Map(activeHabits.map(h => [h.id, h])), [activeHabits]);
  const start = startId && byId.has(startId) ? startId : null;
  const state = useOverlayState({ defaultOpen: !!start });
  const orderKey = CHAIN_ORDER_KEY + ':' + fullHabitsList[0]?.user_id;
  const chainOrderSnapshot = useSyncExternalStore(subscribeToChainOrder, () => getChainOrderSnapshot(orderKey), () => "");
  const [rest,setRest]=useState(0);
  const [currentId, setCurrentId] = useState<string | null>(start);
  const [currentChainId, setCurrentChainId] = useState<string>();
  const [completedChainId, setCompletedChainId] = useState<string | null>(null);
  const [autoExpandChainId, setAutoExpandChainId] = useState<string | null>(null);

  const bgDragX = useMotionValue(0);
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
    return buildHabitChains(fullHabitsList, routines, selectedDate).filter(chain => !paused(chain.routine?.pauses,selectedDate) && (chain.routine || selectedDate >= chainStart(chain.habits)))
      .map(chain => ({ ...chain, habits: chain.habits.flatMap(h => byId.get(h.id) ?? []) }))
      .filter(chain => chain.habits.length > 0).map(chain => {
      const done = chain.habits.filter(confirmed).length;
      return { ...chain, done, next: chain.habits.find(h => !confirmed(h)) };
    }).sort((a, b) => {
      if (order.length) {
        const aIndex = order.indexOf(a.id);
        const bIndex = order.indexOf(b.id);
        if (aIndex !== bIndex) return (aIndex < 0 ? Number.MAX_SAFE_INTEGER : aIndex) - (bIndex < 0 ? Number.MAX_SAFE_INTEGER : bIndex);
      }
      return minuteOfDay(a.time) - minuteOfDay(b.time);
    });
  }, [fullHabitsList, routines, byId, journal.confirmed, selectedDate, today, chainOrderSnapshot]);

  const featuredChain = chainProgress.find(item => item.next) ?? chainProgress[0];

  const moveChain = useCallback((chainId: string, targetChainId: string) => {
    const ids = chainProgress.map((chain) => chain.id);
    const currentIndex = ids.indexOf(chainId);
    const targetIndex = ids.indexOf(targetChainId);
    if (currentIndex < 0 || targetIndex < 0 || targetIndex === currentIndex) return;
    try {
      const saved = JSON.parse(chainOrderSnapshot || "[]");
      const order = moveVisible(Array.isArray(saved) ? saved : [], ids, chainId, targetChainId);
      localStorage.setItem(orderKey, JSON.stringify(order));
      window.dispatchEvent(new Event("habits-chain-order"));
    } catch {
      toast.danger(t.errors.saveFail);
    }
  }, [chainProgress, t, chainOrderSnapshot, orderKey]);

  const current = currentId ? byId.get(currentId) : undefined;
  const cat = current ? categories.find(c => c.id === current.category_id) : undefined;
  const chain = chainProgress.find(item => (!currentChainId || item.id === currentChainId) && item.habits.some(h => h.id === currentId));
  const index = chain?.habits.findIndex(h => h.id === currentId) ?? -1;
  const [nextHabit, nextNextHabit] = chain?.habits.slice(index + 1).filter(h => !done(h)) ?? [];
  const currentOptLog = current && getLog(current.id);
  const completedChainName = chainProgress.find(c => c.id === completedChainId && !c.next)?.name;
  const saving = !!journal.pending;

  function openChain(id: string, chainId?: string) {
    if (saving || !byId.has(id)) return;
    bgDragX.set(0);
    setCompletedChainId(null);
    setRest(0);
    setCurrentChainId(chainId);
    setCurrentId(id);
    state.open();
  }

  function advance(skipped = false) {
    bgDragX.set(0);
    if (nextHabit) {
      setRest(!skipped && current?.plan?.rest_seconds ? Date.now()+current.plan.rest_seconds*1000:0);
      setCurrentChainId(chain?.id);
      setCurrentId(nextHabit.id);
      return;
    }
    if (chain && !skipped && !chain.next) {
      setCompletedChainId(chain.id);
      const i = chainProgress.indexOf(chain);
      const next = [...chainProgress.slice(i + 1), ...chainProgress.slice(0, i)].find(c => c.next);
      if (next?.next) {
        setAutoExpandChainId(next.id);
        setCurrentChainId(next.id);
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
      <div className="mx-auto mb-5 flex max-w-2xl flex-wrap items-center justify-between gap-3">
        <DateNavigator today={today} selectedDate={selectedDate} handleSelectDate={handleSelectDate} />
        {routines && selectedDate === today && (
          <OfflineStatus saving={saving} habits={activeHabits} logs={journal.confirmed}
            owner={fullHabitsList[0]?.user_id} today={today} lang={lang} />
        )}
      </div>
      {/* Habits View: List or Chain */}
      <JournalNotice journal={journal} />
      {!state.isOpen && routines && <GuidedClock habits={fullHabitsList} zone={timeZone}/>}
      {journal.state==="ready" && routines && <ScheduleNotices habits={fullHabitsList} logs={journal.logs} today={today} date={selectedDate}/>}
      {journal.state === "ready" && <TodayHome prefs={prefs}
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
                  <div className="flex w-full items-center justify-between gap-2 rounded-xl bg-surface px-3 py-2 text-sm">
                    <span className="truncate">{selectedDate} {chain && <>· {chain.name} · {index+1}/{chain.habits.length}</>}</span>
                    {journal.undo && <Button size="sm" isDisabled={saving} onPress={() => journal.undo?.()}>{t.today.undo}</Button>}
                    <button type="button" aria-label={lang === "es" ? "Cerrar" : "Close"} className="size-10 shrink-0 text-xl" onClick={state.close}>×</button>
                  </div>
                  {!!rest && <BreakClock key={rest} until={rest} skip={()=>setRest(0)}/>}
                  {current.versions && selectedDate===today && <GuidedClock habits={fullHabitsList} current={current} zone={timeZone}/>}
                  {current.versions && current.tracking_mode==="count" && <details key={current.id} className="w-full rounded-xl bg-surface p-3 text-sm">
                    <summary className="cursor-pointer">{lang==="es"?"Editar cantidades":"Edit quantities"}</summary>
                    {(current.counters?.length ? current.counters : [null]).map(c=>{
                      const value = c ? currentOptLog?.counts?.[c.id] : currentOptLog?.count;
                      return <form key={(c?.id ?? "single")+value} className="mt-2 flex items-center gap-2" onSubmit={e=>{
                        e.preventDefault();
                        const value=Number(new FormData(e.currentTarget).get("amount"));
                        void journal.save(current,selectedDate,{kind:"set",value,counterId:c?.id});
                      }}>
                        <label className="min-w-0 flex-1">{c?.name ?? current.name}
                          <input className="ml-2 w-20 rounded-lg border border-border p-2" type="number" required name="amount"
                            min={0} max={2147483647} defaultValue={value ?? ""} />
                        </label>
                        <Button size="sm" isDisabled={saving} type="submit">{lang==="es"?"Guardar":"Save"}</Button>
                      </form>;
                    })}
                  </details>}
                  {journal.conflict && <JournalNotice journal={journal} />}
                  <CardQueue bgDragX={bgDragX} nextHabit={nextHabit} nextNextHabit={nextNextHabit}
                    current={current}
                    cat={cat}
                    localCount={currentOptLog?.count ?? null}
                    localCounts={currentOptLog?.counts ?? {}}
                    bump={bump}
                    onStartDismiss={dismiss}
                    onDismissComplete={() => advance()}
                    onSkip={() => advance(true)}
                    canSkip={!!chain}
                    isSkipping={saving}
                    retry={journal.failedHabit === current.id ? journal.retry : undefined}
                  />

                </div>
              ) : null}
            </Modal.Dialog>
          </Modal.Container>
        </Modal.Backdrop>
      </Modal>}
    </>
  );
}
