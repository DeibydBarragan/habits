import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { Button, Card, Spinner } from "@heroui/react";
import { useLang } from "./language";
import { AppTooltip } from "./app-tooltip";
import { JournalNotice } from "./journal-notice";
import type { useJournal } from "./use-journal";
import { habitAt, canEditDay, type Habit, type HabitChain } from "@/lib/types";
import { habitDay, chainDay } from "@/lib/domain/daily";

function dayColors(backgroundColor: string) {
  if (!/^#[0-9a-f]{6}$/i.test(backgroundColor)) return undefined;
  const [r,g,b] = [1,3,5].map(i=>{
    const channel = parseInt(backgroundColor.slice(i,i+2),16)/255;
    return channel <= .04045 ? channel/12.92 : ((channel+.055)/1.055)**2.4;
  });
  return {backgroundColor, color: .2126*r+.7152*g+.0722*b > .179 ? "#000" : "#fff"};
}

function monthGrid(year: number, month: number) {
  const first = new Date(year, month - 1, 1);
  const startIsoDay = (first.getDay() + 6) % 7; // 0=lun
  const daysInMonth = new Date(year, month, 0).getDate();
  const cells: (string | null)[] = [];
  for (let i = 0; i < startIsoDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(`${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  }
  return cells;
}

function useNoTooltips() {
  const [noTip, setNoTip] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px), (pointer: coarse)");
    const update = () => setNoTip(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return noTip;
}


type Month = { y: number; m: number };
type Props = {
  period: {start:string;end:string};
  today: string;
  journal: ReturnType<typeof useJournal>;
  ym: Month;
  setYm: Dispatch<SetStateAction<Month>>;
} & ({ habit: Habit; chain?: never } | { chain: HabitChain; habit?: never });

export function ReportCalendar({ period, habit, chain, today, journal, ym, setYm }: Props) {
  const { t, lang } = useLang();
  const [editing,edit]=useState("");
  const selected=habit && canEditDay(habit,editing,today) && editing.startsWith(ym.y+"-"+String(ym.m).padStart(2,"0")) && editing>=period.start && editing<=period.end ? habitAt(habit,editing) : null;
  const noTooltips = useNoTooltips();
  const logsByHabit = journal.logs;
  const activeColor = chain?.habits[0]?.color ?? "#6366f1";
  const month = ym.y + "-" + String(ym.m).padStart(2, "0");
  const cells = monthGrid(ym.y, ym.m);
  const logMap = habit && logsByHabit.get(habit.id);

  function cycleDay(date: string) {
    if (!habit || journal.pending || journal.state !== "ready" || !canEditDay(habit, date, today)) return;
    const row = logMap?.get(date);
    const status = row?.partial ? undefined : row?.status;
    void journal.save(habit, date, status === "missed" ? { kind: "clear" } :
      { kind: "mark", status: status === "done" ? "missed" : "done" });
  }

  function dayLabel(date: string): string {
    return new Date(date + "T12:00:00").toLocaleDateString(lang === "es" ? "es-ES" : "en-US", {
      day: "numeric",
      month: "short",
    });
  }

  return (
      <div className="w-full max-lg:order-first lg:w-88 xl:w-96 shrink-0 lg:sticky lg:top-24">
        <Card className="rounded-2xl bg-surface border border-border/50">
          <Card.Content className="p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between">
              <Button size="sm" variant="ghost" isDisabled={!!journal.pending || month <= "1000-01"} onPress={() => setYm((p) => (p.m === 1 ? { y: p.y - 1, m: 12 } : { y: p.y, m: p.m - 1 }))}>
                ‹ {t.reports.prev}
              </Button>
              <p className="text-sm font-semibold tabular-nums">{ym.m}/{ym.y}</p>
              <Button size="sm" variant="ghost" isDisabled={!!journal.pending || month >= today.slice(0, 7)} onPress={() => setYm((p) => (p.m === 12 ? { y: p.y + 1, m: 1 } : { y: p.y, m: p.m + 1 }))}>
                {t.reports.next} ›
              </Button>
            </div>
          {habit ? <>
            {(journal.state !== "ready" || journal.failedHabit === habit?.id) &&
              <JournalNotice journal={journal} />}
            <div className="grid grid-cols-7 gap-1" role="group" aria-label={t.reports.editDay}>
              {journal.state === "ready" && cells.map((date, i) => {
                if (!date) return <span key={i} />;
                const l = logMap?.get(date);
                const active = date>=period.start && date<=period.end && canEditDay(habit, date, today);
                const isToday = date === today && date<=period.end;
                const isSaving = journal.pending?.date === date && journal.pending.habitId === habit.id;
                const status = habitDay(habit, date, today, l);
                const statusLabel =
                  status === "pending" ? t.habit.pendingToday :
                  status === "future" ? t.reports.future
                  : status === "rest" ? t.habit.restDay
                  : !l ? t.reports.clear
                  : status === "progress" ? t.reports.progress
                  : status === "done" ? t.today.done : t.today.missed;
                const dotClass =
                  status === "done" ? ""
                  : l && status === "missed" ? "bg-danger"
                  : status === "rest" ? "border border-border"
                  : "bg-default";
                const dayButton = (
                  <button
                    type="button"
                    disabled={!active || !!journal.pending}
                    onClick={() => habit.versions && habitAt(habit,date).tracking_mode==="count" ? edit(date) : cycleDay(date)}
                    aria-label={`${dayLabel(date)}: ${statusLabel}`}
                    aria-live="polite"
                    className={`flex w-full h-full cursor-pointer items-center justify-center rounded-lg text-[11px] tabular-nums transition ${!active ? "text-muted/40" : active && status === "done" ? "font-semibold text-white" : status === "progress" ? "bg-amber-500/15 text-amber-600" : l && status === "missed" ? "bg-danger/15 text-danger" : "bg-default text-muted hover:text-foreground"} ${isToday ? "ring-2 ring-accent" : ""}`}
                    style={active && status === "done" ? dayColors(habit.color) : undefined}
                  >
                    {isSaving ? <Spinner size="sm" color="current" aria-label={t.reports.editDay} /> : Number(date.slice(8))}
                  </button>
                );
                if (noTooltips) {
                  return (
                    <span key={date} className="w-full aspect-square">
                      {dayButton}
                    </span>
                  );
                }
                return (
                  <AppTooltip
                    key={date}
                    content={
                      <span className="flex items-center gap-1.5 text-xs tabular-nums">
                        <span
                          className={`h-2 w-2 rounded-full ${dotClass}`}
                          style={status === "done" ? dayColors(habit.color) : undefined}
                        />
                        {dayLabel(date)} · {statusLabel}
                      </span>
                    }
                    className="w-full aspect-square"
                  >
                    {dayButton}
                  </AppTooltip>
                );
              })}
            </div>
            {selected && habit && journal.state==="ready" && <fieldset disabled={!!journal.pending} className="mt-4 space-y-2 border-t border-border pt-3 text-sm">
              <legend>{t.reports.editDay} · {editing}</legend>
              {(selected.counters?.length ? selected.counters : [{id:"",name:selected.name,unit:selected.unit,target_count:selected.target_count}]).map(c=>{
                const row=logMap?.get(editing);
                const value=c.id ? row?.counts?.[c.id] : row?.count;
                return <form key={[habit.id,editing,c.id,value,row?.revision].join("/")} className="flex items-end gap-2" onSubmit={e=>{
                  e.preventDefault();
                  const amount=Number(new FormData(e.currentTarget).get("amount"));
                  void journal.save(habit,editing,{kind:"set",value:amount,...(c.id?{counterId:c.id}:{})});
                }}>
                  <label className="min-w-0 flex-1">{c.name} · {c.target_count} {c.unit}
                    <input name="amount" className="mt-1 w-full rounded-xl border border-border p-2" type="number" min="0" max="2147483647" required defaultValue={value??""}/>
                  </label>
                  <button className="rounded-xl bg-accent px-3 py-2 text-accent-foreground">{lang==="es"?"Guardar":"Save"}</button>
                </form>;
              })}
              <div className="flex gap-4 text-xs">
                <button onClick={()=>void journal.save(habit,editing,{kind:"clear"})}>{t.reports.clear}</button>
                <button onClick={()=>edit("")}>{lang==="es"?"Cerrar":"Close"}</button>
              </div>
            </fieldset>}
            {journal.undo && <button disabled={!!journal.pending} className="mt-2 text-sm underline" onClick={()=>void journal.undo?.()}>{lang==="es"?"Deshacer":"Undo"}</button>}
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: habit.color }} />
                {t.today.done}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-danger" />
                {t.today.missed}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-default" />
                {t.reports.clear}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-border" />
                {t.habit.restDay}
              </span>
            </div>
          </> : <>
            {journal.state !== "ready" && <JournalNotice journal={journal} />}
            <div className="grid grid-cols-7 gap-1" role="group" aria-label={chain.name}>
              {journal.state === "ready" && cells.map((date, i) => {
                if (!date) return <span key={i} />;

                const isToday = date === today;
                const status = chainDay(chain.habits, logsByHabit, date, today, chain);
                const isRest = date<period.start || date>period.end || status === "rest" || status === "future";
                const statusLabel =
                  status === "done" ? t.views.chainCompleted
                  : status === "missed" ? t.today.missed
                  : status === "future" ? t.reports.future
                  : status === "progress" ? t.reports.progress
                  : status === "rest" ? t.habit.restDay : t.habit.pendingToday;

                const dotClass =
                  status === "done" ? ""
                  : status === "missed" ? "bg-danger"
                  : status === "rest" ? "border border-border"
                  : "bg-default";

                const dayCell = (
                  <div
                    aria-label={`${dayLabel(date)}: ${statusLabel}`}
                    className={`flex w-full h-full select-none items-center justify-center rounded-lg text-[11px] tabular-nums transition ${isRest ? "text-muted/40" : status === "done" ? "font-semibold text-white" : status === "missed" ? "bg-danger/15 text-danger font-medium" : "bg-default text-muted"} ${isToday ? "ring-2 ring-accent" : ""}`}
                    style={!isRest && status === "done" ? dayColors(activeColor) : undefined}
                  >
                    {Number(date.slice(8))}
                  </div>
                );
                if (noTooltips) {
                  return (
                    <span key={date} className="w-full aspect-square">
                      {dayCell}
                    </span>
                  );
                }
                return (
                  <AppTooltip
                    key={date}
                    content={
                      <span className="flex items-center gap-1.5 text-xs tabular-nums">
                        <span
                          className={`h-2 w-2 rounded-full ${dotClass}`}
                          style={status === "done" ? dayColors(activeColor) : undefined}
                        />
                        {dayLabel(date)} · {statusLabel}
                      </span>
                    }
                    className="w-full aspect-square"
                  >
                    {dayCell}
                  </AppTooltip>
                );
              })}
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: activeColor }} />
                {t.views.chainCompleted}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-danger" />
                {t.today.missed}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-default" />
                {t.habit.pendingToday}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-border" />
                {t.habit.restDay}
              </span>
            </div>
          </>}
          </Card.Content>
        </Card>
      </div>
  );
}
