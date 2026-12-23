"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { enqueue, account, openAgenda } from "@/lib/offline";
import { changeLog } from "@/actions/logs";
import { loadMonth } from "@/actions/history";
import { detailStart } from "@/lib/streak";
import { habitAt, canEditDay, toLocalISODate, type Habit, type HabitLog } from "@/lib/types";
import { applyCommand, snapshot, type LogCommand, type LogValue, type Write } from "@/lib/domain/logs";
import type { Logs } from "@/lib/domain/daily";

export function useLocalDay(initial: string, serverZone?: string, pinned = false) {
  const [today, setToday] = useState(initial);
  const router = useRouter();
  useEffect(() => {
    const sync = () => {
      const current = toLocalISODate(new Date(), pinned ? serverZone : undefined);
      const zone = pinned ? undefined : Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (current !== today) setToday(current);
      if (current !== initial || (zone && zone !== serverZone)) {
        if (zone)
          document.cookie = "user-tz=" + encodeURIComponent(zone) + ";path=/;max-age=31536000;SameSite=Lax";
        router.refresh();
      }
    };
    sync();
    const now = new Date();
    const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const midnight = setTimeout(sync, nextDay.getTime() - now.getTime() + 50);
    const timer = setInterval(sync, 30000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(midnight);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [initial, today, serverZone, router, pinned]);
  return today;
}

type Operation = { habit: Habit; date: string; command: LogCommand; write?: Write; conflict?: boolean };
type Undo = { habit: Habit; date: string; previous: LogValue | null; write?: Write };
type Edit = { habitId: string; date: string; log: HabitLog | null };
type Page = { key: string; rows: HabitLog[] | null };

// Mount a separate session for each account/day. Changes to a past date never
// reuse today's value, even if the response arrives after navigation.
export function useJournal(owner: string, today: string, month: string, base: Logs, loaded = false) {
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState<Page>();
  const key = owner + "/" + month + "/" + attempt;
  const remote = !loaded && month + "-01" < detailStart(today);
  useEffect(() => {
    if (!remote || !owner) return;
    let disposed = false;
    loadMonth(month, owner)
      .catch(() => null)
      .then((rows) => {
        if (!disposed) setPage({ key, rows });
      });
    return () => {
      disposed = true;
    };
  }, [key, owner, remote, month]);

  const state = !remote ? "ready" : page?.key !== key ? "loading" : page.rows ? "ready" : "error";
  const [changes, setChanges] = useState<Map<string, Edit>>(new Map());
  const [pending, setPending] = useState<Edit | null>(null);
  const [last, setLast] = useState<Undo | null>(null);
  const [failed, setFailed] = useState<Operation | null>(null);
  const locked = useRef(false);

  const confirmed = useMemo(() => {
    const result: Logs = new Map(base);
    const copied = new Set<string>();
    const put = (id: string, date: string, log: HabitLog | null) => {
      if (!copied.has(id)) {
        result.set(id, new Map(base.get(id)));
        copied.add(id);
      }
      if (log) result.get(id)!.set(date, log);
      else result.get(id)!.delete(date);
    };
    if (remote && page?.key === key && page.rows) {
      for (const [id, rows] of base) {
        for (const date of rows.keys()) if (date.startsWith(month)) put(id, date, null);
      }
      for (const row of page.rows) put(row.habit_id, row.date, row);
    }
    for (const edit of changes.values()) put(edit.habitId, edit.date, edit.log);
    return result;
  }, [base, changes, remote, key, page, month]);

  const logs = useMemo(() => {
    if (!pending) return confirmed;
    const rows = new Map(confirmed.get(pending.habitId));
    if (pending.log) rows.set(pending.date, pending.log);
    else rows.delete(pending.date);
    return new Map(confirmed).set(pending.habitId, rows);
  }, [pending, confirmed]);

  async function save(habit: Habit, date: string, command: LogCommand, retryWrite?: Write) {
    if (
      locked.current ||
      state !== "ready" ||
      habit.user_id !== owner ||
      date.slice(0, 7) !== month ||
      !canEditDay(habit, date, today)
    )
      return false;
    locked.current = true;
    setFailed(null);
    const habitId = habit.id;
    const id = owner + "/" + habitId + "/" + date;
    const existing = confirmed.get(habitId)?.get(date);
    let write = retryWrite;
    try {
      if (habit.versions && !write) {
        write = { operationId: crypto.randomUUID(), expected: existing?.revision ?? null };
      }
      const value = applyCommand(habitAt(habit, date), snapshot(existing), command);
      setPending({ habitId, date, log: value && { ...value, date, id, habit_id: habitId, user_id: owner } });
      if (write && "indexedDB" in window && date === today) {
        const local = await account(owner).catch(() => null);
        if (local?.agenda?.date === date && (!navigator.onLine || local.queue.length)) {
          await enqueue(owner, habit.id, date, command, write);
          openAgenda();
          return true;
        }
      }
      const result = write
        ? await changeLog(habitId, date, command, write)
        : await changeLog(habitId, date, command);
      if ("error" in result) {
        setFailed({ habit, date, command, write, conflict: result.error === "conflict" });
        return false;
      }
      setChanges((prev) => new Map(prev).set(id, { habitId, date, log: result.row }));
      const undoWrite =
        write && command.kind !== "undo"
          ? {
              operationId: crypto.randomUUID(),
              undoOf: write.operationId,
              expected: result.row?.revision ?? null,
            }
          : undefined;
      setLast(command.kind === "undo" ? null : { habit, date, previous: result.previous, write: undoWrite });
      return true;
    } catch (error) {
      if (
        write &&
        "indexedDB" in window &&
        date === today &&
        (!navigator.onLine || error instanceof TypeError)
      ) {
        try {
          await enqueue(owner, habit.id, date, command, write);
          openAgenda();
          return true;
        } catch {}
      }
      setFailed({ habit, date, command, write });
      return false;
    } finally {
      setPending(null);
      locked.current = false;
    }
  }

  return {
    state,
    logs,
    confirmed,
    pending,
    save,
    reload: () => setAttempt((n) => n + 1),
    failedHabit: failed?.habit.id,
    conflict: failed?.conflict,
    retry:
      failed && !failed.conflict && failed.date.slice(0, 7) === month
        ? () => save(failed.habit, failed.date, failed.command, failed.write)
        : undefined,
    undo:
      last && last.date.slice(0, 7) === month
        ? () => save(last.habit, last.date, { kind: "undo", previous: last.previous }, last.write)
        : undefined,
  };
}
