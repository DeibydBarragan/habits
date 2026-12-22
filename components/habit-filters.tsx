import { useEffect, useMemo, useState } from "react";
import { Filter, Layers, Search, Workflow, X } from "lucide-react";
import { buildHabitChains } from "@/lib/chains";
import type { Routine, Habit, HabitCategory } from "@/lib/types";
import { useLang } from "./language";
import { CategoryIcon } from "./category-icon";

export function useHabitFilters(habits: Habit[], today: string, routines?: Routine[]) {
  const [activeTab, setActiveTab] = useState<"habits" | "chains">("habits");
  // Search & Filter state (input inmediato + query con debounce para no re-filtrar por tecla)
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "build" | "avoid">("all");
  const [timeFilter, setTimeFilter] = useState<string>("all");

  useEffect(() => {
    const id = setTimeout(() => setDebouncedQuery(searchQuery), 150);
    return () => clearTimeout(id);
  }, [searchQuery]);

  // Build all habit chains
  const chains = useMemo(() => buildHabitChains(habits, routines, today), [habits, routines, today]);

  // Filtered habits
  const filteredHabits = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return habits.filter((h) => {
      if (q && !h.name.toLowerCase().includes(q)) return false;
      if (catFilter !== "all" && h.category_id !== catFilter) return false;
      if (typeFilter !== "all" && h.type !== typeFilter) return false;
      return true;
    });
  }, [habits, debouncedQuery, catFilter, typeFilter]);

  // Filtered chains
  const filteredChains = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    return chains.filter((c) => {
      if (q) {
        const matchesName = c.name.toLowerCase().includes(q);
        const matchesHabit = c.habits.some((h) => h.name.toLowerCase().includes(q));
        if (!matchesName && !matchesHabit) return false;
      }
      if (timeFilter !== "all") {
        if (timeFilter === "custom") {
          if (!c.time || ["morning", "afternoon", "night", "anytime"].includes(c.time)) {
            return false;
          }
        } else if ((c.time || "anytime") !== timeFilter) {
          return false;
        }
      }
      return true;
    });
  }, [chains, debouncedQuery, timeFilter]);

  // Paginación progresiva: evita montar 100+ tarjetas + Stagger de golpe en móvil
  const filterKey = JSON.stringify([debouncedQuery, catFilter, typeFilter, timeFilter, activeTab]);
  const [pagination, setPagination] = useState({ key: filterKey, pages: 1 });
  const pages = pagination.key === filterKey ? pagination.pages : 1;
  const visibleHabits = pages * 18;
  const visibleChains = pages * 12;
  const showMore = () => setPagination({ key: filterKey, pages: pages + 1 });


  return {
    activeTab, setActiveTab, searchQuery, setSearchQuery, catFilter, setCatFilter, typeFilter, setTypeFilter,
    timeFilter, setTimeFilter, filteredHabits, filteredChains, chains, visibleHabits, visibleChains, showMore,
  };
}

export function HabitFilters({ filters, categories, habits }: {
  filters: ReturnType<typeof useHabitFilters>;
  categories: HabitCategory[];
  habits: Habit[];
}) {
  const { t } = useLang();
  const { activeTab, setActiveTab, searchQuery, setSearchQuery, catFilter, setCatFilter,
    typeFilter, setTypeFilter, timeFilter, setTimeFilter, chains } = filters;
  return (
    <>
      {/* Tabs & Search Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-border/40">
        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-surface/60 dark:bg-zinc-900/60 backdrop-blur-md border border-white/20 dark:border-white/10 w-fit shadow-xs">
          <button
            type="button"
            onClick={() => {
              setActiveTab("habits");
              setSearchQuery("");
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === "habits"
                ? "bg-accent text-accent-foreground shadow-xs"
                : "text-muted hover:text-foreground"
            }`}
          >
            <Layers size={14} />
            <span>{t.views.tabHabits}</span>
            <span className="text-[11px] opacity-80 font-normal tabular-nums">({habits.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("chains");
              setSearchQuery("");
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === "chains"
                ? "bg-accent text-accent-foreground shadow-xs"
                : "text-muted hover:text-foreground"
            }`}
          >
            <Workflow size={14} />
            <span>{t.views.tabChains}</span>
            <span className="text-[11px] opacity-80 font-normal tabular-nums">({chains.length})</span>
          </button>
        </div>

        {/* Search input */}
        <div className="relative w-full md:w-72">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeTab === "habits"
                ? `${t.common?.search || "Buscar"} ${t.views.tabHabits.toLowerCase()}…`
                : `${t.common?.search || "Buscar"} ${t.views.tabChains.toLowerCase()}…`
            }
            className="w-full h-9 pl-9 pr-8 text-xs rounded-xl bg-surface/50 dark:bg-zinc-900/50 backdrop-blur-md border border-white/20 dark:border-white/10 text-foreground placeholder:text-muted focus:border-accent outline-none transition-colors"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-foreground"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Quick Filters */}
      {activeTab === "habits" ? (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-muted flex items-center gap-1 mr-1">
            <Filter size={12} />
            <span>{t.views?.filter || "Filtros"}:</span>
          </span>

          {/* Type Filter */}
          <button
            type="button"
            onClick={() => setTypeFilter("all")}
            className={`px-2.5 py-1 rounded-xl text-xs font-medium transition cursor-pointer backdrop-blur-sm ${
              typeFilter === "all"
                ? "bg-accent/15 text-accent font-semibold border border-accent/30"
                : "bg-surface/60 dark:bg-zinc-900/60 text-muted hover:text-foreground border border-white/10 dark:border-white/5"
            }`}
          >
            {t.common?.all || "Todos"}
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter("build")}
            className={`px-2.5 py-1 rounded-xl text-xs font-medium transition cursor-pointer backdrop-blur-sm ${
              typeFilter === "build"
                ? "bg-accent/15 text-accent font-semibold border border-accent/30"
                : "bg-surface/60 dark:bg-zinc-900/60 text-muted hover:text-foreground border border-white/10 dark:border-white/5"
            }`}
          >
            {t.habit.build}
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter("avoid")}
            className={`px-2.5 py-1 rounded-xl text-xs font-medium transition cursor-pointer backdrop-blur-sm ${
              typeFilter === "avoid"
                ? "bg-accent/15 text-accent font-semibold border border-accent/30"
                : "bg-surface/60 dark:bg-zinc-900/60 text-muted hover:text-foreground border border-white/10 dark:border-white/5"
            }`}
          >
            {t.habit.avoid}
          </button>

          {/* Category Filter Chips */}
          <div className="h-4 w-[1px] bg-border/40 mx-1 hidden sm:block" />
          <button
            type="button"
            onClick={() => setCatFilter("all")}
            className={`px-2.5 py-1 rounded-xl text-xs font-medium transition cursor-pointer backdrop-blur-sm ${
              catFilter === "all"
                ? "bg-accent/15 text-accent font-semibold border border-accent/30"
                : "bg-surface/60 dark:bg-zinc-900/60 text-muted hover:text-foreground border border-white/10 dark:border-white/5"
            }`}
          >
            {t.categories.title} ({t.common?.all || "Todas"})
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCatFilter(catFilter === c.id ? "all" : c.id)}
              className={`px-2.5 py-1 rounded-xl text-xs font-medium transition flex items-center gap-1.5 cursor-pointer backdrop-blur-sm ${
                catFilter === c.id
                  ? "bg-accent/15 text-accent font-semibold border border-accent/30"
                  : "bg-surface/60 dark:bg-zinc-900/60 text-muted hover:text-foreground border border-white/10 dark:border-white/5"
              }`}
            >
              <span style={{ color: c.color }}>
                <CategoryIcon icon={c.icon} size={12} />
              </span>
              <span>{c.name}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-muted flex items-center gap-1 mr-1">
            <Filter size={12} />
            <span>{t.views.timeSlot}:</span>
          </span>
          {[
            { id: "all", label: t.common?.all || "Todas" },
            { id: "morning", label: `🌅 ${t.views.morning}` },
            { id: "afternoon", label: `☀️ ${t.views.afternoon}` },
            { id: "night", label: `🌙 ${t.views.night}` },
            { id: "anytime", label: t.views.anytime },
            { id: "custom", label: `⏰ ${t.views.customTime}` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTimeFilter(item.id)}
              className={`px-2.5 py-1 rounded-xl text-xs font-medium transition cursor-pointer backdrop-blur-sm ${
                timeFilter === item.id
                  ? "bg-accent/15 text-accent font-semibold border border-accent/30"
                  : "bg-surface/60 dark:bg-zinc-900/60 text-muted hover:text-foreground border border-white/10 dark:border-white/5"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
