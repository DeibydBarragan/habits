import { ProgressBar } from "@heroui/react";
import { useLang } from "./language";

export function ReportChart({ view, activeDone, activeTotal, activePct, activeColor }: {
  view: "bar" | "pie";
  activeDone: number;
  activeTotal: number;
  activePct: number;
  activeColor: string;
}) {
  const { t } = useLang();
  // Common pie radius
  const R = 44;
  const C = 2 * Math.PI * R;
  const activeMiss = Math.max(0, activeTotal - activeDone);
  const doneFrac = activeTotal ? activeDone / activeTotal : 0;
  return (
    activeTotal === 0 ? (
      <p className="text-sm text-muted py-2">{t.reports.empty}</p>
    ) : view === "bar" ? (
      <div className="space-y-2 py-1">
        <ProgressBar aria-label={t.reports.complianceRate} value={activePct}>
          <ProgressBar.Track className="h-3.5 rounded-full bg-default/20">
            <ProgressBar.Fill style={{ background: activeColor, width: `${activePct}%` }} className="rounded-full" />
          </ProgressBar.Track>
        </ProgressBar>
        <div className="flex justify-between text-xs text-muted">
          <span>0%</span>
          <span className="font-semibold text-foreground">{activePct}%</span>
          <span>100%</span>
        </div>
      </div>
    ) : (
      <div className="flex items-center gap-6 py-2">
        <svg width="100" height="100" viewBox="0 0 110 110" role="img" aria-label={`${t.today.done} ${activeDone}/${activeTotal} (${activePct}%), ${t.today.missed} ${activeMiss}`} className="shrink-0">
          <circle cx="55" cy="55" r={R} fill="none" strokeWidth="12" className="stroke-default/20" />
          <circle
            cx="55"
            cy="55"
            r={R}
            fill="none"
            stroke={activeColor}
            strokeWidth="12"
            strokeLinecap="round"
            strokeDasharray={`${C * doneFrac} ${C}`}
            transform="rotate(-90 55 55)"
          />
        </svg>
        <div className="flex flex-col gap-2 text-xs tabular-nums">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: activeColor }} />
            <span>{t.today.done}: <strong className="text-foreground">{activeDone}</strong> ({activePct}%)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-danger shrink-0" />
            <span>{t.today.missed}: <strong className="text-foreground">{activeMiss}</strong> ({100 - activePct}%)</span>
          </div>
        </div>
      </div>
    )
  );
}
