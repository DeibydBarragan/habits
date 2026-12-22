"use client";

import type { Routine } from "@/lib/types";

import { useState } from "react";
import { useLocalDay } from "./use-journal";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { Button, useOverlayState } from "@heroui/react";
import { FolderPlus, Plus, Pencil } from "lucide-react";
import { FadeIn } from "./animated";
import { useLang } from "./language";
import { useHabitFilters, HabitFilters } from "./habit-filters";
import { HabitCards, ChainCards } from "./habit-cards";
import { CategoryForm, Categories } from "./habit-categories";
import { toLocalISODate, type Habit, type HabitCategory, type HabitChain, type HabitLog } from "@/lib/types";
import type { Streak } from "@/lib/streak";

// Modales y formularios pesados fuera del bundle inicial (solo se descargan al abrirse)
const GlassModal = dynamic(
  () => import("@/components/glass-modal").then((m) => m.GlassModal),
  { ssr: false }
);
const HabitForm = dynamic(
  () => import("@/components/habit-form").then((m) => m.HabitForm),
  { ssr: false }
);
const ChainPipelineModal = dynamic(
  () => import("@/components/chain-pipeline-modal").then((m) => m.ChainPipelineModal),
  { ssr: false }
);
const ChainEditModal = dynamic(
  () => import("@/components/chain-edit-modal").then((m) => m.ChainEditModal),
  { ssr: false }
);

type Props = {
  habits: Habit[];
  categories: HabitCategory[];
  streaks: Record<string, Streak>;
  logsByHabit?: Map<string, Map<string, HabitLog>>;
  routines?: Routine[];
  timeZone?: string;
  today?: string;
};

export function HabitsClient({
  habits,
  categories,
  streaks,
  logsByHabit = new Map(),
  routines,
  timeZone,
  today: initialToday = toLocalISODate(),
}: Props) {
  const { t } = useLang();
  const router = useRouter();
  const createModal = useOverlayState();
  const editModal = useOverlayState();
  const catCreateModal = useOverlayState();
  const catEditModal = useOverlayState();

  const today = useLocalDay(initialToday, timeZone, !!routines);

  const [editing, setEditing] = useState<Habit | null>(null);
  const [editingCat, setEditingCat] = useState<HabitCategory | null>(null);
  const [previewChain, setPreviewChain] = useState<HabitChain | null>(null);
  const [editingChain, setEditingChain] = useState<HabitChain | null>(null);
  const [formKey, setFormKey] = useState(0);

  const filters = useHabitFilters(habits, today, routines);
  function openEdit(h: Habit) {
    setEditing(h);
    editModal.open();
  }

  function openCatEdit(c: HabitCategory) {
    setEditingCat(c);
    catEditModal.open();
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Top Header */}
      <FadeIn className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-balance">{t.habit.title}</h1>
          <p className="mt-1 text-sm text-muted">{t.habit.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="primary" onPress={() => createModal.open()}>
            <span className="flex items-center gap-1.5">
              <Plus size={16} />
              {t.habit.new}
            </span>
          </Button>
        </div>
      </FadeIn>

      <HabitFilters filters={filters} categories={categories} habits={habits} />
      {filters.activeTab === "habits" ? (
        <div className="flex flex-col lg:flex-row gap-6 items-start w-full">
          <HabitCards filters={filters} categories={categories} streaks={streaks} openEdit={openEdit} />
          <Categories categories={categories} create={() => catCreateModal.open()} openCatEdit={openCatEdit} />
        </div>
      ) : (
        <ChainCards filters={filters} categories={categories} logsByHabit={logsByHabit} today={today}
          setEditingChain={setEditingChain} setPreviewChain={setPreviewChain} />
      )}

      {/* Read-only Chain Pipeline Modal */}
      {previewChain && (
        <ChainPipelineModal
          isOpen={!!previewChain}
          onClose={() => setPreviewChain(null)}
          chainName={previewChain.name}
          chainTime={previewChain.time}
          habits={previewChain.habits}
          categories={categories}
        />
      )}

      {/* Chain Edit Modal */}
      {editingChain && (
        <ChainEditModal
          isOpen={!!editingChain}
          onClose={() => setEditingChain(null)}
          headHabitId={editingChain.headId}
          initialName={editingChain.name.endsWith("→ ...") ? "" : editingChain.name}
          initialTime={editingChain.time}
          onSuccess={() => {
            router.refresh();
          }}
        />
      )}

      {/* Modal: New Habit */}
      {createModal.isOpen && (
        <GlassModal
          state={createModal}
          title={t.habit.new}
          maxWidth="lg"
        >
          <HabitForm allowZero={!!routines}
            key={formKey}
            categories={categories}
            habits={habits}
            onDone={() => {
              createModal.close();
              setFormKey((k) => k + 1);
            }}
          />
        </GlassModal>
      )}

      {/* Modal: Edit Habit */}
      {editModal.isOpen && (
        <GlassModal
          state={editModal}
          title={t.habit.edit}
          maxWidth="lg"
        >
          {editing && (
            <HabitForm allowZero={!!routines}
              key={editing.id}
              categories={categories}
              habits={habits}
              initial={editing}
              onDone={() => editModal.close()}
            />
          )}
        </GlassModal>
      )}

      {/* Modal: New Category */}
      {catCreateModal.isOpen && (
        <GlassModal
          state={catCreateModal}
          title={t.categories.new}
          icon={<FolderPlus size={18} className="text-accent" />}
          maxWidth="sm"
        >
          <CategoryForm
            key={formKey}
            defaultColor={categories[0]?.color ?? "#64748B"}
            onDone={() => {
              catCreateModal.close();
              setFormKey((k) => k + 1);
            }}
          />
        </GlassModal>
      )}

      {/* Modal: Edit Category */}
      {catEditModal.isOpen && (
        <GlassModal
          state={catEditModal}
          title={`${t.categories.edit} “${editingCat?.name}”`}
          icon={<Pencil size={18} className="text-accent" />}
          maxWidth="sm"
        >
          {editingCat && (
            <CategoryForm
              key={editingCat.id}
              category={editingCat}
              onDone={() => catEditModal.close()}
            />
          )}
        </GlassModal>
      )}
    </div>
  );
}
