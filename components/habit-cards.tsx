import {ScheduleEditor} from "./schedule-editor";
import type { ReactNode } from "react";
import { Button, Card } from "@heroui/react";
import { Clock, Eye, Pencil, Workflow } from "lucide-react";
import { CategoryIcon } from "./category-icon";
import { useLang } from "./language";
import { Stagger, StaggerItem } from "./animated";
import { StreakBadge } from "./streak-badge";
import { DeleteModal } from "./delete-modal";
import { archiveHabit } from "@/actions/habits";
import type { ChainStats } from "@/lib/chains";
import type { Habit, HabitCategory, HabitChain } from "@/lib/types";
import type { Streak } from "@/lib/streak";

import type { useHabitFilters } from "./habit-filters";
import { formatChainTime } from "./format-chain-time";

function EmptyList({icon,title,description}:{icon:ReactNode;title:string;description:string}) {
  return <Card className="rounded-2xl border border-border bg-surface">
    <Card.Content className="flex flex-col items-center gap-2 p-8 text-center">
      <span className="text-4xl text-muted" aria-hidden>{icon}</span>
      <p className="font-semibold">{title}</p>
      <p className="max-w-md text-sm text-muted">{description}</p>
    </Card.Content>
  </Card>;
}

type Cards = { filters: ReturnType<typeof useHabitFilters>; categories: HabitCategory[] };

export function HabitCards({ awards,suggest,today,zone,filters, categories, streaks, openEdit }: Cards & {
  awards:Record<string,string|null>; suggest:boolean;
  today:string; zone?:string;
  streaks: Record<string, Streak>;
  openEdit: (habit: Habit) => void;
}) {
  const { t, lang } = useLang();
  const archive = lang==="es" ? "Archivar hábito" : "Archive habit";
  const { filteredHabits, visibleHabits, activeTab, showMore } = filters;
  return (
    <div className="flex-1 min-w-0 flex flex-col gap-3 w-full">
      {filteredHabits.length === 0 ? (
        <EmptyList icon="○" title={t.habit.emptyTitle} description={t.habit.emptySub} />
      ) : (
        <>
        <Stagger key={activeTab} className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filteredHabits.slice(0, visibleHabits).map((h) => {
            const cat = categories.find((c) => c.id === h.category_id);
            return (
              <StaggerItem key={h.id} className="h-full cv-auto">
                <Card className="rounded-2xl bg-surface h-full border border-border/50 hover:border-border/80 transition-all">
                  <Card.Content className="p-3 sm:p-4 flex flex-col justify-between h-full">
                    <div className="flex items-start gap-2">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                        style={{ backgroundColor: h.color + "30", color: h.color }}
                      >
                        <CategoryIcon icon={cat?.icon ?? "other"} size={19} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-semibold">{h.name}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="text-xs text-muted">{h.type === "build" ? t.habit.build : t.habit.avoid}</span>
                          {h.counters && h.counters.length > 0 ? (
                            <span className="text-xs text-muted tabular-nums">
                              · {h.counters.length} {t.habit.multiCounter.toLowerCase()}
                            </span>
                          ) : h.tracking_mode === "count" ? (
                            <span className="text-xs text-muted tabular-nums">
                              · {t.habit.counter} {h.target_count}{h.unit ? ` ${h.unit}` : ""}
                            </span>
                          ) : null}
                        </div>
                        {streaks[h.id] && (
                          <div className="mt-2">
                            <StreakBadge streak={streaks[h.id]} kind={h.type} />
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button isIconOnly variant="ghost" size="sm" aria-label={t.categories.edit} onPress={() => openEdit(h)}>
                          <Pencil size={15} />
                        </Button>
                        <DeleteModal
                          title={archive}
                          message={h.name + (lang==="es" ? " · Se conserva el historial." : " · Your history is kept.")}
                          ariaLabel={archive + " " + h.name}
                          confirmLabel={archive}
                          onConfirm={() => archiveHabit(h.id,true)}
                        />
                      </div>
                    </div>
                    {awards[h.id] && <p className="mt-2 text-sm font-semibold text-accent">{awards[h.id]==="goal"?(lang==="es"?"Meta alcanzada":"Goal reached"):awards[h.id]==="return"?(lang==="es"?"Retomaste el hábito":"Back on track"):(lang==="es"?"Tres días activos seguidos":"Three active days in a row")}</p>}
                    {h.versions && <ScheduleEditor suggest={suggest} item={h} today={today} zone={zone}/>}
                  </Card.Content>
                </Card>
              </StaggerItem>
            );
          })}
        </Stagger>
        {filteredHabits.length > visibleHabits && (
          <Button
            variant="secondary"
            className="self-center mt-1 rounded-xl"
            onPress={showMore}
          >
            {t.common.more} ({visibleHabits}/{filteredHabits.length})
          </Button>
        )}
        </>
      )}
    </div>
  );
}

export function ChainCards({ filters, categories, chainStats, today, setEditingChain, setPreviewChain }: Cards & {
  chainStats: Record<string,ChainStats>;
  today: string;
  setEditingChain: (chain: HabitChain) => void;
  setPreviewChain: (chain: HabitChain) => void;
}) {
  const { t } = useLang();
  const { chains, filteredChains, visibleChains, showMore } = filters;
  return (
    <div className="flex flex-col gap-4 w-full">
      {filteredChains.length === 0 ? (
        <EmptyList icon={<Workflow size={36}/>}
          title={chains.length ? t.views.emptyChainsFilter : t.views.emptyChainsTitle}
          description={chains.length ? t.views.emptyChainsFilterSub : t.views.emptyChainsSub} />
      ) : (
        <>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredChains.slice(0, visibleChains).map((chain) => {
            const stats = chainStats[chain.id];

            return (
              <Card
                key={chain.id}
                className="rounded-2xl bg-surface border border-border/50 hover:border-accent/40 transition-all flex flex-col justify-between cv-auto"
              >
                <Card.Content className="p-5 flex flex-col gap-4">
                  {/* Card Header: Chain Name, Time Slot, and Edit action */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-base text-foreground truncate">{chain.name}</h3>
                        {chain.time && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-accent/10 border border-accent/20 text-accent">
                            <Clock size={11} />
                            <span>{formatChainTime(chain.time, t)}</span>
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted">
                        {chain.habits.length} {t.views.chainProgress}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        isIconOnly
                        size="sm"
                        variant="ghost"
                        aria-label={t.views.editChain}
                        className="h-8 w-8 text-muted hover:text-foreground rounded-lg"
                        onPress={() => setEditingChain(chain)}
                      >
                        <Pencil size={14} />
                      </Button>
                    </div>
                  </div>

                  {chain.routine && <ScheduleEditor item={chain.routine} today={today}/>}
                  {/* Stats Row: Chain streak and 30d compliance */}
                  <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-border/30">
                    {chain.routine?.estimated !== false && <p className="basis-full text-xs text-muted">{t.reports.estimate}</p>}
                    <StreakBadge streak={stats.streak} kind="build" />
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-default/20 text-foreground tabular-nums">
                      {stats.activeDays ? stats.rate30d + "%" : t.reports.noData} {t.reports.complianceRate} (30d)
                    </span>
                  </div>

                  {/* Connected Habits Flow Pills */}
                  <div className="flex items-center gap-1.5 flex-wrap py-1">
                    {chain.habits.map((h, i) => {
                      const cat = categories.find((c) => c.id === h.category_id);
                      return (
                        <div key={h.id} className="flex items-center gap-1.5">
                          <span
                            className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-xl border border-border/40 bg-surface/80"
                            style={{ borderLeftColor: h.color, borderLeftWidth: 3 }}
                          >
                            <span style={{ color: h.color }}>
                              <CategoryIcon icon={cat?.icon ?? "other"} size={13} />
                            </span>
                            <span className="truncate max-w-[120px]">{h.name}</span>
                          </span>
                          {i < chain.habits.length - 1 && (
                            <span className="text-muted text-xs">→</span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* View Pipeline Modal Trigger */}
                  <div className="pt-2 border-t border-border/30 flex justify-end">
                    <Button
                      size="sm"
                      variant="secondary"
                      className="text-xs font-medium"
                      onPress={() => setPreviewChain(chain)}
                    >
                      <Eye size={13} className="mr-1.5" />
                      <span>{t.views.viewPipeline}</span>
                    </Button>
                  </div>
                </Card.Content>
              </Card>
            );
          })}
        </div>
        {filteredChains.length > visibleChains && (
          <Button
            variant="secondary"
            className="self-center rounded-xl"
            onPress={showMore}
          >
            {t.common.more} ({visibleChains}/{filteredChains.length})
          </Button>
        )}
        </>
      )}
    </div>
  );
}
