import { Button } from "@heroui/react";
import { Minus, Plus } from "lucide-react";
import { goalReached } from "@/lib/domain/daily";
import type { Habit } from "@/lib/types";

export function TodayCounters({ current, localCount, localCounts, bump, disabled }: {
  current: Habit;
  localCount: number | null;
  localCounts?: Record<string, number>;
  bump: (d: 1 | -1, counterId?: string) => void;
  disabled: boolean;
}) {
  return current.counters && current.counters.length > 0 ? (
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
                aria-label={`-${current.increment_by ?? 1} ${c.name}`}
                className="h-7 w-7 rounded-xl active:scale-95 transition-transform"
                isDisabled={disabled} onPress={() => bump(-1, c.id)}
              >
                <Minus size={13} />
              </Button>
              <Button
                isIconOnly
                size="sm"
                variant="secondary"
                aria-label={`+${current.increment_by ?? 1} ${c.name}`}
                className="h-7 w-7 rounded-xl active:scale-95 transition-transform"
                isDisabled={disabled} onPress={() => bump(1, c.id)}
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
        aria-label={"-" + (current.increment_by ?? 1)}
        className="h-8 w-8 rounded-xl active:scale-95 transition-transform"
        isDisabled={disabled} onPress={() => bump(-1)}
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
        aria-label={"+" + (current.increment_by ?? 1)}
        className="h-8 w-8 rounded-xl active:scale-95 transition-transform"
        isDisabled={disabled} onPress={() => bump(1)}
      >
        <Plus size={15} />
      </Button>
    </div>
  );
}
