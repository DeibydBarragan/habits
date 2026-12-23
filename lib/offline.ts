import { applyCommand, snapshot, type LogCommand, type LogValue, type Write } from "./domain/logs";
import { habitAt, type Habit, type HabitLog } from "./types";

export type Agenda = {
  owner: string;
  date: string;
  updated: number;
  habits: Habit[];
  rows: Record<string, HabitLog | null>;
  lang: string;
};
type Operation = {
  owner: string;
  habit: string;
  date: string;
  command: LogCommand;
  write: Write;
  local: LogValue | null;
  previous: LogValue | null;
  problem?: "conflict" | "rejected";
  remote?: HabitLog | null;
};
export type State = {
  agenda?: Agenda;
  queue: Operation[];
  last?: Operation;
  retryAt?: number;
  failures?: number;
  expired?: boolean;
};
export const channel = "habits:offline:v1";
let opening: Promise<IDBDatabase> | undefined;
function database() {
  return (opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("habits-agenda", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("accounts");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));
}
function notify() {
  if (typeof BroadcastChannel !== "undefined") {
    const c = new BroadcastChannel(channel);
    c.postMessage("update");
    c.close();
  }
  window.dispatchEvent(new Event(channel));
}
export async function active(): Promise<string> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const req = db.transaction("accounts").objectStore("accounts").get("active");
    req.onsuccess = () => resolve(req.result ?? "");
    req.onerror = () => reject(req.error);
  });
}
export async function activate(owner: string) {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("accounts", "readwrite");
    const store = tx.objectStore("accounts");
    const current = store.get("active");
    current.onsuccess = () => {
      const old = current.result;
      if (old && old !== owner) {
        const saved = store.get(old);
        saved.onsuccess = () => {
          if (!saved.result?.queue.length) store.delete(old);
        };
      }
    };
    store.put(owner, "active");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
  notify();
}
// All reads, projected values and the queue share one serializable IndexedDB transaction.
export async function account(owner: string, update?: (s: State) => void): Promise<State> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("accounts", update ? "readwrite" : "readonly");
    const table = tx.objectStore("accounts");
    const identity = table.get("active");
    const req = table.get(owner);
    let state: State;
    req.onsuccess = () => {
      if (!owner || identity.result !== owner) {
        tx.abort();
        return;
      }
      state = req.result ?? { queue: [] };
      try {
        if (update) {
          update(state);
          table.put(state, owner);
        }
      } catch (error) {
        reject(error);
        tx.abort();
      }
    };
    tx.oncomplete = () => {
      resolve(state);
      if (update) notify();
    };
    tx.onabort = () => reject(tx.error ?? Error("account changed"));
  });
}
export function saveAgenda(agenda: Agenda) {
  return account(agenda.owner, (s) => {
    if (s.queue.length) return;
    if (
      s.last &&
      (s.last.date !== agenda.date || s.last.write.expected !== (agenda.rows[s.last.habit]?.revision ?? null))
    )
      s.last = undefined;
    s.agenda = agenda;
    s.expired = false;
  });
}
export function enqueue(owner: string, habit: string, date: string, command: LogCommand, write?: Write) {
  return account(owner, (s) => {
    const a = s.agenda;
    const h = a?.habits.find((x) => x.id === habit);
    if (!a || !h?.versions || a.date !== date || h.user_id !== owner || s.queue.some((q) => q.problem))
      throw Error("agenda unavailable");
    const row = a.rows[habit];
    const previous = snapshot(row);
    const local = applyCommand(habitAt(h, date), previous, command);
    const tail = s.queue.at(-1) ?? s.last;
    if (
      command.kind === "undo" &&
      (!tail ||
        tail.habit !== habit ||
        tail.command.kind === "undo" ||
        tail.write.operationId !== write?.undoOf)
    )
      throw Error("stale undo");
    const op: Operation = {
      owner,
      habit,
      date,
      command,
      local,
      previous,
      write: write ?? { operationId: crypto.randomUUID(), expected: row?.revision ?? null },
    };
    if (s.queue.some((x) => x.write.operationId === op.write.operationId)) return;
    s.queue.push(op);
    a.rows[habit] = local
      ? { ...local, id: op.write.operationId, user_id: owner, habit_id: habit, date, revision: row?.revision }
      : null;
  });
}
export function undo(owner: string, op: Operation) {
  return enqueue(
    owner,
    op.habit,
    op.date,
    { kind: "undo", previous: op.previous },
    { operationId: crypto.randomUUID(), expected: op.write.expected, undoOf: op.write.operationId },
  );
}
export function resolveProblem(owner: string, choice: "local" | "server" | "retry") {
  return account(owner, (s) => {
    const head = s.queue[0];
    if (!head?.problem || !s.agenda) return;
    if (choice === "server") {
      const related = s.queue.filter((o) => o.habit === head.habit);
      s.queue = s.queue.filter((o) => o.habit !== head.habit);
      const base = related[0].previous;
      s.agenda.rows[head.habit] =
        head.remote !== undefined
          ? head.remote
          : base
            ? {
                ...base,
                id: head.habit,
                habit_id: head.habit,
                date: head.date,
                user_id: owner,
                revision: head.write.expected ?? undefined,
              }
            : null;
      s.last = undefined;
    } else {
      if (choice === "local" && head.command.kind !== "undo")
        head.write.expected = head.remote?.revision ?? null;
      delete head.problem;
      delete head.remote;
    }
  });
}
export async function flush(owner: string, force = false) {
  const work = async () => {
    let sent = 0;
    while (navigator.onLine) {
      const state = await account(owner);
      const head = state.queue[0];
      if (
        !head ||
        head.owner !== owner ||
        head.problem ||
        (!force && (state.expired || (state.retryAt ?? 0) > Date.now()))
      )
        break;
      const id = head.write.operationId;
      const change = (fn: (s: State, q: Operation) => void) =>
        account(owner, (s) => {
          if (s.queue[0]?.write.operationId === id) fn(s, s.queue[0]);
        });
      try {
        const response = await fetch("/api/offline", {
          method: "POST",
          cache: "no-store",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            owner,
            habit: head.habit,
            date: head.date,
            command: head.command,
            write: head.write,
          }),
          signal: AbortSignal.timeout(15000),
        });
        if (response.status === 401) {
          await change((s) => {
            s.expired = true;
          });
          break;
        }
        if (response.status >= 500) throw Error("temporary");
        const result = await response.json();
        if (!response.ok || !("row" in result)) {
          await change((s, q) => {
            q.problem = response.status === 409 ? "conflict" : "rejected";
            q.remote = result.remote;
            s.expired = false;
          });
          break;
        }
        const row: HabitLog | null = result.row;
        if (
          row &&
          (row.user_id !== owner || row.habit_id !== head.habit || row.date !== head.date || !row.revision)
        )
          throw Error("invalid receipt");
        await change((s, q) => {
          s.queue.shift();
          s.expired = false;
          s.retryAt = 0;
          s.failures = 0;
          const next = s.queue.find((o) => o.habit === q.habit && o.date === q.date);
          if (next) next.write.expected = row?.revision ?? null;
          else if (s.agenda) s.agenda.rows[q.habit] = row;
          s.last = {
            ...q,
            previous: result.previous,
            write: { ...q.write, expected: row?.revision ?? null },
          };
          if (!s.queue.length && s.agenda) s.agenda.updated = Date.now();
        });
        sent++;
      } catch {
        await change((s) => {
          s.failures = (s.failures ?? 0) + 1;
          s.retryAt = Date.now() + Math.min(60000, 1000 * 2 ** s.failures);
        });
        break;
      }
    }
    return sent;
  };
  return navigator.locks ? navigator.locks.request(channel + owner, work) : work();
}

// The static agenda is outside the Next router and must load without an RSC request.
export function openAgenda() {
  window.location.assign(new URL("/offline.html", window.location.origin).href);
}
