import { useState, useTransition } from "react";
import { Button, Card, Input, Label, Spinner, TextField, toast } from "@heroui/react";
import { Pencil, Plus } from "lucide-react";
import { useLang } from "./language";
import { CategoryIcon } from "./category-icon";
import { IconPicker } from "./icon-picker";
import { ColorPicker } from "./color-picker";
import { DeleteModal } from "./delete-modal";
import { createCategory, updateCategory, deleteCategory } from "@/actions/categories";
import { attempt } from "@/lib/result";
import type { HabitCategory } from "@/lib/types";

export function Categories({ categories, create, openCatEdit }: {
  categories: HabitCategory[];
  create: () => void;
  openCatEdit: (cat: HabitCategory) => void;
}) {
  const { t } = useLang();
  return (
    <div className="w-full lg:w-72 xl:w-80 shrink-0 lg:sticky lg:top-24">
      <Card className="rounded-2xl bg-surface border border-border/50">
        <Card.Content className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold">{t.categories.title}</p>
            <Button size="sm" variant="ghost" onPress={create}>
              <span className="flex items-center gap-1"><Plus size={14} />{t.categories.new}</span>
            </Button>
          </div>
          <div className="mt-3 flex flex-col gap-1.5">
            {categories.map((c) => (
              <div key={c.id} className="flex items-center gap-2 text-sm p-1.5 rounded-xl hover:bg-default/10 transition-colors">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ backgroundColor: c.color + "30", color: c.color }}>
                  <CategoryIcon icon={c.icon} size={15} />
                </span>
                <span className="flex-1 truncate font-medium">{c.name}</span>
                <Button isIconOnly variant="ghost" size="sm" aria-label={`${t.categories.edit} ${c.name}`} onPress={() => openCatEdit(c)}>
                  <Pencil size={13} />
                </Button>
                <DeleteModal
                  title={t.del.titleCategory}
                  message={t.categories.delConfirm(c.name)}
                  ariaLabel={t.categories.delLabel(c.name)}
                  onConfirm={() => deleteCategory(c.id)}
                />
              </div>
            ))}
            {categories.length === 0 && <p className="text-sm text-muted">{t.categories.empty}</p>}
          </div>
        </Card.Content>
      </Card>
    </div>
  );
}

export function CategoryForm({ category, defaultColor, onDone }: {
  category?: HabitCategory;
  defaultColor?: string;
  onDone: () => void;
}) {
  const { t } = useLang();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function handle(fd: FormData) {
    startTransition(async () => {
      setError(undefined);
      const res = await attempt(category ? updateCategory(category.id, fd) : createCategory(fd));
      if (res?.error) setError(t.errors[res.error]);
      else {
        toast.success(category ? t.categories.updated : t.toasts.categorySaved);
        onDone();
      }
    });
  }

  return (
    <form onSubmit={e => { e.preventDefault(); handle(new FormData(e.currentTarget)); }} className="flex flex-col gap-4">
      <TextField fullWidth isRequired name="name" defaultValue={category?.name ?? ""} autoFocus>
        <Label className="text-xs font-semibold">{t.categories.name}</Label>
        <Input
          maxLength={30}
          autoComplete="off"
          spellCheck={false}
          className="mt-1 rounded-xl glass-input"
        />
      </TextField>
      <IconPicker label={t.categories.icon} defaultValue={category?.icon} />
      <ColorPicker label={t.habit.color} defaultValue={category?.color ?? defaultColor ?? "#64748B"} />
      {error && (
        <p aria-live="polite" className="text-xs text-danger">
          {error}
        </p>
      )}
      <div className="pt-2 flex justify-end">
        <Button
          fullWidth
          variant="primary"
          type="submit"
          isDisabled={pending}
          className="rounded-xl shadow-xs font-semibold"
        >
          {pending ? (
            <span className="flex items-center gap-2">
              <Spinner size="sm" color="current" /> {t.categories.saving}
            </span>
          ) : (
            category ? t.categories.save : t.categories.add
          )}
        </Button>
      </div>
    </form>
  );
}
