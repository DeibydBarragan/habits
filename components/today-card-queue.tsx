import { useCallback, useEffect, useRef, useState, type ComponentProps } from "react";
import { animate, motion, useMotionValue, useTransform, type MotionValue } from "framer-motion";
import { Button } from "@heroui/react";
import { SkipForward } from "lucide-react";
import { CategoryIcon } from "./category-icon";
import { TodayCounters } from "./today-counters";
import { useLang } from "./language";
import type { Habit, HabitCategory } from "@/lib/types";

export function CardQueue({ bgDragX, nextHabit, nextNextHabit, ...card }: ComponentProps<typeof SwipeCard> & {
  nextHabit?: Habit;
  nextNextHabit?: Habit;
  bgDragX: MotionValue<number>;
}) {
  const bgScale1 = useTransform(bgDragX, [-240, 0, 240], [1, 0.95, 1]);
  const bgY1 = useTransform(bgDragX, [-240, 0, 240], [0, 10, 0]);
  const bgOpacity1 = useTransform(bgDragX, [-240, 0, 240], [1, 0.85, 1]);

  const bgScale2 = useTransform(bgDragX, [-240, 0, 240], [0.95, 0.90, 0.95]);
  const bgY2 = useTransform(bgDragX, [-240, 0, 240], [10, 20, 10]);
  const bgOpacity2 = useTransform(bgDragX, [-240, 0, 240], [0.85, 0.55, 0.85]);

  return (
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
        <SwipeCard key={card.current.id} {...card}
          onDragProgress={x => bgDragX.set(x)}
          onDragCancel={() => { animate(bgDragX, 0, { duration: 0.22, ease: [0.16, 1, 0.3, 1] }); }}
        />
      </div>
    </div>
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
      if (e.target instanceof HTMLInputElement) return;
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

      {current.tracking_mode === "count" && (
        <TodayCounters current={current} localCount={localCount} localCounts={localCounts}
          bump={bump} disabled={!!isSkipping || isDismissing} />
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
