"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useJournal, useLocalDay } from "./use-journal";
import { Button, Card, ProgressBar } from "@heroui/react";
import { BarChart3, Layers, PieChart, Workflow } from "lucide-react";
import { useLang } from "@/components/language";
import { FadeIn } from "@/components/animated";
import { AppTooltip } from "./app-tooltip";
import { ReportCalendar } from "./report-calendar";
import { ReportChart } from "./report-chart";
import { HabitSummary, ChainSummary } from "./report-summary";
import { formatChainTime } from "./format-chain-time";
const SearchableSelect = dynamic(
  () => import("@/components/searchable-select").then((m) => m.SearchableSelect),
  { ssr: false }
);
import { CategoryIcon } from "@/components/category-icon";
import { buildHabitChains, computeChainStats } from "@/lib/chains";
import { type Routine, type Habit, type HabitCategory, type HabitLog } from "@/lib/types";
import { habitStreak } from "@/lib/streak";
import { ReportInsights, PeriodPicker } from "./report-insights";
import { reportPeriod } from "@/lib/reports";
import { habitStart } from "@/lib/types";
import { habitRate30 } from "@/lib/domain/daily";

type Props = {
  scoped?:boolean;
  query?: Record<string,string|string[]|undefined>;
  habits: Habit[];
  categories: HabitCategory[];
  routines?: Routine[];
  timeZone?: string;
  logsByHabit?: Map<string, Map<string, HabitLog>>;
  today: string;
};

export function ReportsClient(props: Props) {
  const today = useLocalDay(props.today, props.timeZone, !!props.routines);
  return <ReportsSession key={(props.habits[0]?.user_id ?? "") + today} {...props} today={today} />;
}

function ReportsSession({ scoped,query = {}, routines, habits, categories, logsByHabit: base = new Map(), today }: Props) {
  const { t } = useLang();
  const [reportMode, setReportMode] = useState<"habits" | "chains">(query.mode==="chains"?"chains":"habits");
  const first=habits.reduce((d,h)=>habitStart(h)<d?habitStart(h):d,routines?.reduce((d,r)=>r.valid_from<d?r.valid_from:d,today)??today);
  const router=useRouter();
  const [period,setPeriod]=useState(()=>reportPeriod(String(query.range),today,first,String(query.from),String(query.to)));
  function select(next:typeof period){
    if(!scoped)return setPeriod(next);
    const params=new URLSearchParams(window.location.search);
    params.set("range",next.range);
    params.set("from",next.start);
    params.set("to",next.end);
    router.replace("/informes?"+params.toString(),{scroll:false});
  }
  const ym={y:Number(period.end.slice(0,4)),m:Number(period.end.slice(5,7))};
  function setYm(update:React.SetStateAction<typeof ym>){
    const next=typeof update==="function"?update(ym):update;
    select(reportPeriod("month",today,first,undefined,next.y+"-"+String(next.m).padStart(2,"0")+"-01"));
  }

  // All chains
  const chains = useMemo(() => buildHabitChains(habits, routines, today), [habits, routines, today]);

  // Selected habit / chain
  const [selHabitId, setSelHabitId] = useState<string>(habits.find(h=>h.id===query.item)?.id ?? habits[0]?.id ?? "");
  const [selChainId, setSelChainId] = useState<string>(chains.find(c=>c.id===query.item)?.id ?? chains[0]?.id ?? "");

  const [view, setView] = useState<"bar" | "pie">("bar");
  const month = ym.y + "-" + String(ym.m).padStart(2, "0");
  const journal = useJournal(habits[0]?.user_id ?? "", today, month, base,scoped);
  const logsByHabit = journal.logs;
  const habit = habits.find(h => h.id === selHabitId) ?? habits[0];
  const streak = useMemo(() => habit && habitStreak(habit, logsByHabit, today, period.end), [habit, logsByHabit, today, period.end]);

  // Currently selected chain
  const chain = chains.find((c) => c.id === selChainId) ?? chains[0];

  useEffect(()=>{
    const url=new URL(window.location.href);
    const fields={range:period.range,from:period.start,to:period.end,mode:reportMode,item:reportMode==="chains"?selChainId:selHabitId};
    for(const [key,value] of Object.entries(fields)) url.searchParams.set(key,value);
    window.history.replaceState(null,"",url.toString());
  },[period,reportMode,selChainId,selHabitId]);

  // Options for SearchableSelect
  const habitOptions = useMemo(() => {
    return habits.map((h) => {
      const c = categories.find((cat) => cat.id === h.category_id);
      return {
        id: h.id,
        label: h.name,
        sublabel: c?.name,
        color: h.color,
        icon: c?.icon,
      };
    });
  }, [habits, categories]);

  const chainOptions = useMemo(() => {
    return chains.map((c) => ({
      id: c.id,
      label: c.name,
      sublabel: `${c.habits.length} ${t.views.chainProgress}${c.time ? ` · ${formatChainTime(c.time, t)}` : ""}`,
      color: c.habits[0]?.color ?? "#6366f1",
    }));
  }, [chains, t]);

  const globalHabitRates = useMemo(() => habits.map(h => ({
    habit: h, ...habitRate30(h, logsByHabit, today, period),
  })), [habits, logsByHabit, today, period]);
  const habitRate = globalHabitRates.find(r => r.habit.id === habit?.id) ??
    { done: 0, total: 0, pct: 0, avg: null };

  // Stats for currently selected chain
  // Reuse the comparison result for the selected chain.
  const globalChainRates = useMemo(() => {
    return chains.map((c) => {
      const s = computeChainStats(c, logsByHabit, today, period);
      return { chain: c, ...s };
    });
  }, [chains, logsByHabit, today, period]);
  const chainStats = globalChainRates.find(s => s.chain.id === chain?.id);

  // Comparativas globales: paginadas para no montar 100 ProgressBars de golpe
  const [expanded, setExpanded] = useState("");
  const viewKey = reportMode + selHabitId + selChainId;
  const showAllGlobals = expanded === viewKey;
  // Active item stats
  const activeColor = reportMode === "habits" ? (habit?.color ?? "#3b82f6") : (chain?.habits[0]?.color ?? "#6366f1");
  const activeDone = reportMode === "habits" ? habitRate.done : (chainStats?.completedDays ?? 0);
  const activeTotal = reportMode === "habits" ? habitRate.total : (chainStats?.activeDays ?? 0);
  const activePct = reportMode === "habits" ? habitRate.pct : (chainStats?.rate30d ?? 0);
  const activeMiss = Math.max(0, activeTotal - activeDone);
  const chart = <ReportChart view={view} activeColor={activeColor} activeDone={activeDone}
    activeTotal={activeTotal} activePct={activePct} />;
  const calendar = { period, journal, today, ym, setYm };

  return (
    <div className="flex flex-col gap-5">
      {/* Top Filter and Select Bar */}
      <FadeIn className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Toggle Mode: Habits vs Chains */}
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-surface/60 dark:bg-zinc-900/60 backdrop-blur-md border border-white/20 dark:border-white/10 w-fit shrink-0 shadow-xs">
          <button
            type="button"
            onClick={() => setReportMode("habits")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              reportMode === "habits"
                ? "bg-accent text-accent-foreground shadow-xs"
                : "text-muted hover:text-foreground"
            }`}
          >
            <Layers size={13} />
            <span>{t.views.tabHabits}</span>
          </button>
          <button
            type="button"
            onClick={() => setReportMode("chains")}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer ${
              reportMode === "chains"
                ? "bg-accent text-accent-foreground shadow-xs"
                : "text-muted hover:text-foreground"
            }`}
          >
            <Workflow size={13} />
            <span>{t.views.tabChains}</span>
            <span className="text-[11px] opacity-80 tabular-nums">({chains.length})</span>
          </button>
        </div>

        {/* Searchable Combobox Selector */}
        <div className="flex-1 max-w-md w-full">
          {reportMode === "habits" ? (
            <SearchableSelect
              options={habitOptions}
              value={selHabitId}
              onChange={(val) => {
                if (val) setSelHabitId(val);
              }}
              placeholder={t.reports.pick}
              searchPlaceholder={t.common.search}
              allowClear={false}
            />
          ) : (
            <SearchableSelect
              options={chainOptions}
              value={selChainId}
              onChange={(val) => {
                if (val) setSelChainId(val);
              }}
              placeholder={t.views.tabChains}
              searchPlaceholder={t.common.search}
              allowClear={false}
              disabled={chains.length === 0}
            />
          )}
        </div>

        {/* Bar vs Pie Chart Switcher */}
        <div className="flex gap-1 bg-surface/60 dark:bg-zinc-900/60 backdrop-blur-md border border-white/20 dark:border-white/10 rounded-2xl p-1 shadow-xs shrink-0" role="group" aria-label={t.reports.title}>
          <AppTooltip content={t.chart.bar}>
            <Button
              isIconOnly
              size="sm"
              variant={view === "bar" ? "primary" : "ghost"}
              className={`h-8 w-8 rounded-xl ${view === "bar" ? "" : "text-muted hover:text-foreground"}`}
              aria-label={t.chart.barLabel}
              onPress={() => setView("bar")}
            >
              <BarChart3 size={16} />
            </Button>
          </AppTooltip>

          <AppTooltip content={t.chart.pie}>
            <Button
              isIconOnly
              size="sm"
              variant={view === "pie" ? "primary" : "ghost"}
              className={`h-8 w-8 rounded-xl ${view === "pie" ? "" : "text-muted hover:text-foreground"}`}
              aria-label={t.chart.pieLabel}
              onPress={() => setView("pie")}
            >
              <PieChart size={16} />
            </Button>
          </AppTooltip>
        </div>
      </FadeIn>

      {reportMode === "chains" && chain && chain.routine?.estimated !== false && <p className="text-xs text-muted">{t.reports.estimate}</p>}
      <PeriodPicker {...{period,select,first,today}} busy={!!journal.pending} />
      {/* Main Content: Habits Mode */}
      {reportMode === "habits" ? (
        !habit ? (
          <Card className="rounded-2xl bg-surface border border-border/50">
            <Card.Content className="p-8 text-center">
              <p className="text-4xl" aria-hidden>○</p>
              <p className="mt-2 font-medium">{t.reports.empty}</p>
            </Card.Content>
          </Card>
        ) : (
          <div className="flex flex-col lg:flex-row gap-6 items-start w-full">
            {/* Left: Stats & Charts */}
            <div className="flex-1 min-w-0 flex flex-col gap-4 w-full">
              <HabitSummary habit={habit} habitRate={habitRate} streak={streak} />
              <ReportInsights {...{period,today,journal,habit,habits,categories}} />
              {/* Chart Breakdown */}
              <Card className="rounded-2xl bg-surface border border-border/50">
                <Card.Content className="p-5">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-sm font-semibold">{habit.name}</p>
                    <span className="text-xs text-muted tabular-nums">
                      {t.today.done}: <span className="text-foreground font-semibold">{habitRate.done}</span> · {t.today.missed}: <span className="text-foreground font-semibold">{activeMiss}</span>
                    </span>
                  </div>
                  {chart}
                </Card.Content>
              </Card>

              {/* Global Comparative Habits */}
              <Card className="rounded-2xl bg-surface border border-border/50">
                <Card.Content className="p-5">
                  <p className="mb-3 text-sm font-semibold">{t.reports.global}</p>
                  <div className="flex flex-col gap-3">
                    {(showAllGlobals ? globalHabitRates : globalHabitRates.slice(0, 12)).map(({ habit: h, pct, done, total }) => (
                      <div key={h.id} className="cv-auto">
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="truncate font-medium">{h.name}</span>
                          <span className="tabular-nums text-muted">{total ? done + "/" + total + " · " + pct + "%" : t.reports.noData}</span>
                        </div>
                        <ProgressBar value={pct}>
                          <ProgressBar.Track className="h-2 rounded-full bg-default/20">
                            <ProgressBar.Fill style={{ background: h.color, width: `${pct}%` }} className="rounded-full" />
                          </ProgressBar.Track>
                        </ProgressBar>
                      </div>
                    ))}
                  </div>
                  {globalHabitRates.length > 12 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="mt-3 text-xs"
                      onPress={() => setExpanded(showAllGlobals ? "" : viewKey)}
                    >
                      {showAllGlobals ? t.views.hideTrack : `${t.common.more} (${globalHabitRates.length - 12}…)`}
                    </Button>
                  )}
                </Card.Content>
              </Card>
            </div>

            <ReportCalendar key={habit.id} {...calendar} habit={habit} />
          </div>
        )
      ) : (
        /* Main Content: Chains Mode */
        !chain ? (
          <Card className="rounded-2xl bg-surface border border-border/50">
            <Card.Content className="p-8 text-center flex flex-col items-center gap-2">
              <Workflow size={36} className="text-muted/60" />
              <p className="mt-2 font-medium text-base">{t.views.emptyChainsTitle}</p>
              <p className="text-xs text-muted max-w-sm">{t.views.emptyChainsSub}</p>
            </Card.Content>
          </Card>
        ) : (
          <div className="flex flex-col lg:flex-row gap-6 items-start w-full">
            {/* Left: Chain Stats & Charts */}
            <div className="flex-1 min-w-0 flex flex-col gap-4 w-full">
              <ChainSummary chain={chain} chainStats={chainStats} activeColor={activeColor} />
              <ReportInsights {...{period,today,journal,chain,habits,categories}} />
              {/* Chain Visualization Breakdown Card */}
              <Card className="rounded-2xl bg-surface border border-border/50">
                <Card.Content className="p-5">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="text-sm font-semibold truncate">{chain.name}</p>
                      <span className="text-xs text-muted tabular-nums">({chain.habits.length} {t.views.chainProgress})</span>
                    </div>
                    <span className="text-xs text-muted tabular-nums">
                      {t.today.done}: <span className="text-foreground font-semibold">{activeDone}</span> · {t.today.missed}: <span className="text-foreground font-semibold">{activeMiss}</span>
                    </span>
                  </div>

                  {/* Connected habits pills flow */}
                  <div className="flex items-center gap-1.5 flex-wrap pb-3 mb-3 border-b border-border/30">
                    {chain.habits.map((h, i) => {
                      const cat = categories.find((c) => c.id === h.category_id);
                      return (
                        <div key={h.id} className="flex items-center gap-1.5">
                          <span
                            className="inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-lg border border-border/40 bg-surface/80"
                            style={{ borderLeftColor: h.color, borderLeftWidth: 3 }}
                          >
                            <span style={{ color: h.color }}>
                              <CategoryIcon icon={cat?.icon ?? "other"} size={12} />
                            </span>
                            <span className="truncate max-w-[110px]">{h.name}</span>
                          </span>
                          {i < chain.habits.length - 1 && <span className="text-muted text-xs">→</span>}
                        </div>
                      );
                    })}
                  </div>

                  {chart}
                </Card.Content>
              </Card>

              {/* Comparative Chain Fulfillment */}
              <Card className="rounded-2xl bg-surface border border-border/50">
                <Card.Content className="p-5">
                  <p className="mb-3 text-sm font-semibold">{t.views.tabChains} - {t.reports.global}</p>
                  <div className="flex flex-col gap-3">
                    {(showAllGlobals ? globalChainRates : globalChainRates.slice(0, 12)).map(({ chain: c, rate30d, completedDays, activeDays }) => (
                      <div key={c.id} className="cv-auto">
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="truncate font-medium">{c.name}</span>
                          <span className="tabular-nums text-muted">{activeDays ? completedDays + "/" + activeDays + " · " + rate30d + "%" : t.reports.noData}</span>
                        </div>
                        <ProgressBar value={rate30d}>
                          <ProgressBar.Track className="h-2 rounded-full bg-default/20">
                            <ProgressBar.Fill style={{ background: c.habits[0]?.color ?? "#6366f1", width: `${rate30d}%` }} className="rounded-full" />
                          </ProgressBar.Track>
                        </ProgressBar>
                      </div>
                    ))}
                  </div>
                  {globalChainRates.length > 12 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="mt-3 text-xs"
                      onPress={() => setExpanded(showAllGlobals ? "" : viewKey)}
                    >
                      {showAllGlobals ? t.views.hideTrack : `${t.common.more} (${globalChainRates.length - 12}…)`}
                    </Button>
                  )}
                </Card.Content>
              </Card>
            </div>

            <ReportCalendar {...calendar} chain={chain} />
          </div>
        )
      )}
    </div>
  );
}
