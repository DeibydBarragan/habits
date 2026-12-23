"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, Archive, X } from "lucide-react";
import { Button, Spinner } from "@heroui/react";
import { useLang } from "@/components/language";
import { attempt, type ActionResult } from "@/lib/result";
import { GlassModal } from "@/components/glass-modal";

/** Confirmación destructiva dedicada con glassmorphism estilo flashcard */
export function DeleteModal({
  title,
  confirmLabel,
  message,
  ariaLabel,
  onConfirm,
}: {
  title: string;
  confirmLabel?: string;
  message: string;
  ariaLabel: string;
  onConfirm: () => Promise<ActionResult>;
}) {
  const { t } = useLang();
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const handleConfirm = () => {
    startTransition(async () => {
      setError("");
      const result = await attempt(onConfirm());
      if (result.error) {
        setError(t.errors[result.error]);
        return;
      }
      setIsOpen(false);
    });
  };

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        isIconOnly
        aria-label={ariaLabel}
        onPress={() => { setError(""); setIsOpen(true); }}
        className="h-10 w-10 rounded-xl text-muted hover:text-danger hover:bg-danger/10 transition-colors"
      >
        {confirmLabel ? <Archive size={16}/> : <X size={15} />}
      </Button>

      <GlassModal accessibleName={title}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        maxWidth="sm"
        hideHeaderDivider={true}
      >
        <div className="flex flex-col items-center text-center gap-4 py-2">
          {/* Centered Flashcard-style Icon Badge */}
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-danger/15 text-danger border border-danger/25 shadow-xs">
            <AlertTriangle size={32} />
          </span>

          {/* Title & Message */}
          <div className="flex flex-col gap-1.5 max-w-xs">
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              {title}
            </h2>
            <p className="text-sm text-muted leading-relaxed">
              {message}
            </p>
          </div>

          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex items-center gap-3 w-full pt-3">
            <Button
              fullWidth
              variant="secondary"
              className="rounded-xl h-10 font-medium glass-btn"
              onPress={() => setIsOpen(false)}
              isDisabled={pending}
            >
              {t.del.cancel}
            </Button>
            <Button
              fullWidth
              variant="danger"
              className="rounded-xl h-10 font-semibold shadow-xs"
              onPress={handleConfirm}
              isDisabled={pending}
            >
              {pending ? <Spinner size="sm" color="current" /> : confirmLabel ?? t.del.confirm}
            </Button>
          </div>
        </div>
      </GlassModal>
    </>
  );
}
