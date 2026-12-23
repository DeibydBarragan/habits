import { Card } from "@heroui/react";
import { Clock } from "lucide-react";
import { useLang } from "./language";
import { StreakBadge } from "./streak-badge";
import { formatChainTime } from "./format-chain-time";
import type { Habit, HabitChain } from "@/lib/types";
import type { Streak } from "@/lib/streak";
import type { ChainStats } from "@/lib/chains";
import type { habitRate30 } from "@/lib/domain/daily";

export function HabitSummary({ habit, habitRate, streak }: {
  habit: Habit; habitRate: ReturnType<typeof habitRate30>; streak: Streak;
}) {
  const { t,lang } = useLang();
  const flexible=habit.plan?.goals.some(g=>g.unit!=="day");
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
      <Card className="rounded-2xl bg-surface border border-border/50">
        <Card.Content className="p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted uppercase tracking-wider">{t.reports.complianceRate}</span>
              <span className="text-sm font-bold tabular-nums" style={{ color: habit.color }}>{habitRate.total ? habitRate.pct + "%" : t.reports.noData}</span>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">
              {habitRate.done} <span className="text-sm font-normal text-muted">/ {habitRate.total} {flexible?(lang==="es"?"resultados evaluados":"evaluated outcomes"):t.reports.total}</span>
            </p>
          </div>
          {habit.tracking_mode === "count" && habitRate.avg != null && (
            <p className="mt-2 text-xs text-muted tabular-nums">
              {t.reports.avg}: <span className="font-semibold text-foreground">{habitRate.avg.toFixed(1)} {habit.unit ?? ""}</span>
            </p>
          )}
        </Card.Content>
      </Card>

      <Card className="rounded-2xl bg-surface border border-border/50">
        <Card.Content className="p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted uppercase tracking-wider">{t.reports.current}</span>
            {streak && <StreakBadge streak={streak} kind={habit.type} />}
          </div>
          <div className="mt-2 flex items-baseline gap-4">
            <div>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-foreground">
                <span data-testid="report-streak">{streak?.current ?? 0}</span>
              </p>
              <p className="text-[11px] text-muted">{t.reports.current}</p>
            </div>
            <div className="border-l border-border/40 pl-4">
              <p className="text-2xl font-bold tracking-tight tabular-nums text-muted">
                {streak?.best ?? 0}
              </p>
              <p className="text-[11px] text-muted">{t.reports.best}</p>
            </div>
          </div>
        </Card.Content>
      </Card>
    </div>
  );
}

export function ChainSummary({ chain, chainStats, activeColor }: {
  chain: HabitChain; chainStats?: ChainStats; activeColor: string;
}) {
  const { t } = useLang();
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
      <Card className="rounded-2xl bg-surface border border-border/50">
        <Card.Content className="p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted uppercase tracking-wider">{t.reports.complianceRate}</span>
              <span className="text-sm font-bold tabular-nums" style={{ color: activeColor }}>
                {chainStats?.activeDays ? chainStats.rate30d + "%" : t.reports.noData}
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">
              {chainStats?.completedDays ?? 0}{" "}
              <span className="text-sm font-normal text-muted">/ {chainStats?.activeDays ?? 0} {t.reports.total}</span>
            </p>
          </div>
          {chain.time && (
            <p className="mt-2 text-xs text-accent font-medium flex items-center gap-1">
              <Clock size={12} />
              <span>{formatChainTime(chain.time, t)}</span>
            </p>
          )}
        </Card.Content>
      </Card>

      <Card className="rounded-2xl bg-surface border border-border/50">
        <Card.Content className="p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted uppercase tracking-wider">{t.reports.current}</span>
            {chainStats && <StreakBadge streak={chainStats.streak} kind="build" />}
          </div>
          <div className="mt-2 flex items-baseline gap-4">
            <div>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-foreground">
                {chainStats?.streak?.current ?? 0}
              </p>
              <p className="text-[11px] text-muted">{t.reports.current}</p>
            </div>
            <div className="border-l border-border/40 pl-4">
              <p className="text-2xl font-bold tracking-tight tabular-nums text-muted">
                {chainStats?.streak?.best ?? 0}
              </p>
              <p className="text-[11px] text-muted">{t.reports.best}</p>
            </div>
          </div>
        </Card.Content>
      </Card>
    </div>
  );
}
