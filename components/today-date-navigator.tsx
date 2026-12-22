import { useCallback, useRef } from "react";
import { Button } from "@heroui/react";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { AppTooltip } from "./app-tooltip";
import { useLang } from "./language";
import { shiftDate } from "@/lib/types";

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


export function DateNavigator({ today, selectedDate, handleSelectDate }: {
  today: string;
  selectedDate: string;
  handleSelectDate: (date: string) => void;
}) {
  const { lang, t } = useLang();
  const dateInputRef = useRef<HTMLInputElement>(null);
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
    </>
  );
}
