import { account, active, channel, enqueue, flush, resolveProblem, undo, type State } from "../lib/offline";
import type { LogValue } from "../lib/domain/logs";
const root = document.querySelector("main")!;
const status = document.querySelector("#state")!;
const error = document.querySelector("#error")!;
let syncing = false;
let generation = 0;
let previousOwner: string | undefined;
function node(parent: Element, tag: string, text = "", style = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = style;
  parent.append(el);
  return el;
}
function action(parent: Element, label: string, fn: () => Promise<unknown>, primary = false) {
  const b = node(parent, "button", label, primary ? "primary" : "") as HTMLButtonElement;
  b.onclick = async () => {
    b.disabled = true;
    try {
      error.textContent = "";
      await fn();
      await draw();
      void sync(true);
    } catch {
      error.textContent =
        document.documentElement.lang === "en"
          ? "Could not save. Reopen Today."
          : "No se pudo guardar el cambio. Vuelve a abrir Hoy.";
      b.disabled = false;
    }
  };
}
function value(v: LogValue | null | undefined) {
  return v
    ? [
        v.status === "done" ? "✓" : v.partial ? "…" : "×",
        v.count,
        ...Object.entries(v.counts ?? {}).map(([k, n]) => k + " " + n),
      ]
        .filter((x) => x != null)
        .join(" · ")
    : "—";
}
async function draw() {
  const rev = ++generation;
  const owner = await active();
  previousOwner ??= owner;
  const state: State = owner && owner === previousOwner ? await account(owner) : { queue: [] };
  if (rev !== generation) return;
  const a = state.agenda;
  if (previousOwner !== owner) error.textContent = "";
  const en = (a?.lang ?? navigator.language.slice(0, 2)) === "en";
  document.documentElement.lang = en ? "en" : "es";
  document.querySelector("#home")!.textContent = en ? "Back to Today" : "Volver a Hoy";
  root.replaceChildren();
  if (!a || a.owner !== owner) {
    status.textContent = "";
    node(
      root,
      "h1",
      en ? "Open Today online to sync your agenda." : "Abrí Hoy con conexión para sincronizar tu agenda.",
    );
    return;
  }
  const q = state.queue,
    head = q[0];
  const problem = head?.problem;
  status.textContent =
    problem || state.expired
      ? en
        ? "Needs attention"
        : "Requiere atención"
      : syncing
        ? en
          ? "Syncing"
          : "Sincronizando"
        : q.length
          ? en
            ? "Saved on this device"
            : "Guardado en este dispositivo"
          : en
            ? "Synced"
            : "Sincronizado";
  node(root, "h1", "Agenda · " + a.date);
  node(
    root,
    "small",
    (en ? "Last sync · " : "Última sincronización · ") + new Date(a.updated).toLocaleString(a.lang),
  );
  if (!navigator.onLine)
    node(
      root,
      "p",
      en
        ? "Offline · Changes will be sent when you reconnect."
        : "Sin conexión · Los cambios se enviarán cuando vuelvas a tener red.",
    );
  if (q.length) {
    const box = node(root, "aside");
    node(box, "b", q.length + (en ? " pending" : q.length === 1 ? " pendiente" : " pendientes"));
    const controls = node(box, "div", "", "actions");
    if (state.expired) {
      node(box, "p", en ? "Sign in to the original account." : "Iniciá sesión con la cuenta original.");
      const login = node(box, "a", en ? "Sign in" : "Iniciar sesión") as HTMLAnchorElement;
      login.href = "/login";
    } else if (problem) {
      const name = a.habits.find((h) => h.id === head.habit)?.name;
      node(box, "p", name + " · " + head.date);
      node(box, "p", (en ? "Local" : "Dispositivo") + " · " + value(head.local));
      if (problem === "conflict") node(box, "p", (en ? "Server · " : "Servidor · ") + value(head.remote));
      if (problem === "conflict" && head.command.kind !== "undo")
        action(controls, en ? "Use local" : "Usar mi cambio", () => resolveProblem(owner, "local"));
      if (problem === "rejected")
        action(controls, en ? "Retry" : "Reintentar", () => resolveProblem(owner, "retry"));
      const related = q.filter((o) => o.habit === head.habit).length;
      action(
        controls,
        (en ? "Discard changes for this habit" : "Descartar cambios de este hábito") + " (" + related + ")",
        () => resolveProblem(owner, "server"),
      );
    } else action(controls, en ? "Sync now" : "Sincronizar ahora", () => sync(true));
  }
  const last = q.at(-1) ?? state.last;
  if (last && last.command.kind !== "undo" && !problem)
    action(root, en ? "Undo" : "Deshacer", () => undo(owner, last));
  for (const h of a.habits) {
    const card = node(root, "article");
    node(card, "h2", h.name);
    const row = a.rows[h.id];
    node(
      card,
      "small",
      row?.status === "done"
        ? en
          ? "Done"
          : "Hecho"
        : row?.partial
          ? en
            ? "In progress"
            : "En progreso"
          : row
            ? en
              ? "Missed"
              : "Fallado"
            : en
              ? "Pending"
              : "Pendiente",
    );
    if (problem) continue;
    if (h.tracking_mode === "count") {
      for (const c of h.counters?.length ? h.counters : [null]) {
        const count = c ? row?.counts?.[c.id] : row?.count;
        const line = node(card, "div", "", "actions");
        node(
          line,
          "span",
          [c?.name, count ?? 0, "/", c?.target_count ?? h.target_count, c?.unit ?? h.unit].join(" "),
        );
        for (const delta of [-1, 1] as const)
          action(
            line,
            (delta > 0 ? "+" : "−") + (h.increment_by ?? 1),
            () => enqueue(owner, h.id, a.date, { kind: "increment", delta, counterId: c?.id }),
            delta > 0,
          );
      }
    }
    const controls = node(card, "div", "", "actions");
    action(
      controls,
      en ? "Done" : "Hecho",
      () => enqueue(owner, h.id, a.date, { kind: "mark", status: "done" }),
      true,
    );
    action(controls, en ? "Missed" : "Fallado", () =>
      enqueue(owner, h.id, a.date, { kind: "mark", status: "missed" }),
    );
  }
}
async function sync(force = false) {
  if (syncing || !navigator.onLine) return;
  const owner = await active();
  if (!owner || owner !== previousOwner) return;
  const state = await account(owner);
  if (
    !state.queue.length ||
    state.queue[0].problem ||
    (!force && (state.expired || (state.retryAt ?? 0) > Date.now()))
  )
    return;
  syncing = true;
  try {
    await draw();
    await flush(owner, force);
  } finally {
    syncing = false;
    await draw();
  }
}
const render = () =>
  draw().catch(() => {
    root.replaceChildren();
    status.textContent =
      document.documentElement.lang === "en" ? "Agenda unavailable" : "Agenda no disponible";
  });
window.addEventListener(channel, render);
if (typeof BroadcastChannel !== "undefined") new BroadcastChannel(channel).onmessage = render;
window.addEventListener("online", () => {
  void render();
  void sync(true);
});
window.addEventListener("offline", render);
window.addEventListener("pageshow", render);
setInterval(() => void sync().catch(render), 4000);
void render()
  .then(() => sync(true))
  .catch(render);
