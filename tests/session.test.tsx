// @vitest-environment jsdom
import { act, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TodayRunner } from "@/components/today-runner";
import { ReportsClient } from "@/components/reports-client";
import { changeLog } from "@/actions/logs";
import { loadMonth } from "@/actions/history";
import { a, b, group, habit, log, owner, today } from "./fixtures";

vi.mock("@/actions/logs", () => ({ changeLog: vi.fn() }));
vi.mock("@/actions/history", () => ({ loadMonth: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/components/animated", () => ({ FadeIn: Box }));
vi.mock("@/components/app-tooltip", () => ({ AppTooltip: Box }));
vi.mock("@/components/category-icon", () => ({ CategoryIcon: () => null }));

function Box({ children }: { children: ReactNode }) {
  return <div>{children}</div>;
}

// Exercise the real runner, calendar and hooks. Replace presentation-only
// primitives, portals and animation timing so tests control commit order.
vi.mock("@heroui/react", () => ({
  Button: ({ children, isDisabled, onPress, "aria-label": label }: {
    children: ReactNode; isDisabled: boolean; onPress: () => void; "aria-label": string;
  }) => <button aria-label={label} disabled={isDisabled} onClick={onPress}>{children}</button>,
  Modal: Object.assign(({ state, children }: { state: { isOpen: boolean }; children: ReactNode }) =>
    state.isOpen ? <div role="dialog">{children}</div> : null, {
    Backdrop: Box, Container: Box, Dialog: ({ children }: { children: () => ReactNode }) => children(),
  }),
  useOverlayState: ({ defaultOpen }: { defaultOpen: boolean }) => {
    const [isOpen, set] = useState(defaultOpen);
    return { isOpen, open: () => set(true), close: () => set(false) };
  },
  ProgressBar: Object.assign(Box, { Track: Box, Fill: Box }),
  Card: Object.assign(Box, { Content: Box }),
  Spinner: () => null, toast: { danger: vi.fn() },
}));
vi.mock("framer-motion", () => ({
  useMotionValue: () => ({ set: vi.fn() }), useTransform: () => 0,
  motion: { div: Box },
  animate: (_value: unknown, _target: number, config: { onComplete?: () => void }) => {
    if (config.onComplete) setTimeout(config.onComplete, 220);
  },
}));

let root: Root;
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const counted = habit(a, { tracking_mode: "count", target_count: 8 });
const common = { today, timeZone: zone, categories: [], logsByHabit: group([]) };
const button = (text: string, parent: ParentNode = document) => {
  const el = Array.from(parent.querySelectorAll("button")).find(b => b.textContent?.includes(text));
  if (!el) throw Error("Missing button " + text + " in " + document.body.textContent);
  return el;
};
const click = async (el: HTMLElement) => { await act(async () => el.click()); };
const mount = async (ui: ReactNode) => { await act(async () => root.render(ui)); };
function deferred<T>() {
  let resolve!: (result: T) => void;
  const promise = new Promise<T>(res => { resolve = res; });
  return { promise, resolve };
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({matches:true, addEventListener:vi.fn(), removeEventListener:vi.fn()}));
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-22T23:59:50"));
  document.body.innerHTML = "<main></main>";
  root = createRoot(document.querySelector("main")!);
  vi.mocked(changeLog).mockReset();
  vi.mocked(loadMonth).mockReset();
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("R06 · saltar deja el paso pendiente y la rutina reabre en A", async () => {
  const habits = [habit(a, {next_habit_id:b}), habit(b)];
  vi.mocked(changeLog).mockResolvedValue({row:log(b),previous:null});
  await mount(<TodayRunner {...common} allHabits={habits} />);
  await click(button("Empezar cadena"));
  await click(button("Saltar hábito"));
  expect(changeLog).not.toHaveBeenCalled();
  const modal = document.querySelector('[role="dialog"]')!;
  expect(modal.textContent).toContain("Estudiar");
  await click(button("Hecho", modal));
  await act(async () => { vi.advanceTimersByTime(250); });
  expect(changeLog).toHaveBeenCalledWith(b,today,{kind:"mark",status:"done"});
  expect(document.body.textContent).toContain("1/2");
  expect(document.body.textContent).not.toContain("¡Cadena completada!");
  await click(button("Continuar cadena"));
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Leer");
});

it("R06 · celebra solo tras confirmar el último paso", async () => {
  const result = deferred<Awaited<ReturnType<typeof changeLog>>>();
  vi.mocked(changeLog).mockReturnValue(result.promise);
  await mount(<TodayRunner {...common} allHabits={[habit(a,{next_habit_id:b}),habit(b)]} logsByHabit={group([log(a)])} />);
  await click(button("Continuar cadena"));
  await click(button("Hecho", document.querySelector('[role="dialog"]')!));
  expect(document.body.textContent).not.toContain("¡Cadena completada!");
  await act(async () => result.resolve({row:log(b),previous:null}));
  await act(async () => { vi.advanceTimersByTime(250); });
  expect(document.body.textContent).toContain("¡Cadena completada!");
  expect(document.querySelector('[role="dialog"]')).toBeNull();
});

it("R07 · una respuesta tardía no reaparece en la jornada nueva", async () => {
  const result = deferred<Awaited<ReturnType<typeof changeLog>>>();
  vi.mocked(changeLog).mockReturnValue(result.promise);
  await mount(<TodayRunner {...common} initialDate={today} allHabits={[counted]} />);
  await click(button("+1"));
  expect(document.body.textContent).toContain("1 / 8");
  await act(async () => { vi.advanceTimersByTime(30000); });
  await act(async () => result.resolve({row:log(a, today, {count:1}),previous:null}));
  expect(document.body.textContent).not.toContain("1 / 8");
  expect(document.body.textContent).not.toContain("Deshacer");
  await click(button("+1"));
  expect(vi.mocked(changeLog).mock.calls[1][1]).toBe("2026-12-23");
});

it("R09 · un incremento fallido revierte a 3 y se puede reintentar", async () => {
  vi.mocked(changeLog).mockRejectedValueOnce(Error("offline")).mockResolvedValueOnce({
    row:log(a,today,{status:"missed",count:4,partial:true}),previous:null,
  });
  await mount(<TodayRunner {...common} allHabits={[counted]}
    logsByHabit={group([log(a,today,{count:3,status:"missed",partial:true})])} />);
  await click(button("+1"));
  expect(document.body.textContent).toContain("3 / 8");
  await click(button("Reintentar"));
  expect(document.body.textContent).toContain("4 / 8");
  expect(document.body.textContent).toContain("En progreso");
});

it("R09 · editar el calendario requiere datos completos y recupera la celda al fallar", async () => {
  const result = deferred<Awaited<ReturnType<typeof loadMonth>>>();
  vi.mocked(loadMonth).mockReturnValueOnce(result.promise).mockResolvedValueOnce([log(a,"2026-06-12")]);
  vi.mocked(changeLog).mockResolvedValue({ error: "saveFail" });
  await mount(<ReportsClient {...common} habits={[counted]} />);
  for (let i = 0; i < 6; i++) await click(button("Mes anterior"));
  expect(loadMonth).toHaveBeenCalledWith("2026-06",owner);
  expect(document.body.textContent).toContain("Cargando registros");
  expect(document.querySelector('[aria-label="Editar día"] button')).toBeNull();
  await act(async () => result.resolve(null));
  expect(document.querySelector('[aria-label="Editar día"] button')).toBeNull();
  await click(button("Reintentar"));
  const cell = button("12", document.querySelector('[aria-label="Editar día"]')!);
  expect(cell.getAttribute("aria-label")).toContain("Hecho");
  await click(cell);
  expect(cell.getAttribute("aria-label")).toContain("Hecho");
  expect(document.body.textContent).toContain("Reintentar");
});

it("R08 · el acceso rápido no incrementa un subcontador ambiguo", async () => {
  const multi = habit(a, {tracking_mode:"count", counters:[
    {id:"m",name:"Tiempo",target_count:20,unit:"min"},
    {id:"p",name:"Lectura",target_count:10,unit:"páginas"},
  ]});
  await mount(<TodayRunner {...common} allHabits={[multi]}
    logsByHabit={group([log(a,today,{counts:{m:17,p:4},status:"missed",partial:true})])} />);
  expect(document.body.textContent).toContain("17/20 min");
  expect(document.body.textContent).toContain("4/10 páginas");
  expect(document.body.textContent).not.toContain("+1");
  await click(button("Abrir"));
  await act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", {key:"ArrowUp"})); });
  expect(changeLog).not.toHaveBeenCalled();
});

it("R05 · el calendario deshabilita fechas futuras y anteriores al inicio", async () => {
  await mount(<ReportsClient {...common} habits={[habit(a, {created_at: today + "T12:00:00Z"})]} />);
  const calendar = document.querySelector('[aria-label="Editar día"]')!;
  expect(button("21", calendar).disabled).toBe(true);
  expect(button("22", calendar).disabled).toBe(false);
  expect(button("23", calendar).disabled).toBe(true);
});

it("R12 · reintenta con la misma operación y evita deshacer una edición ajena", async () => {
  const h = { ...counted, versions: [{ ...counted, counters: [], valid_from: "2026-01-01", estimated: true }] };
  vi.mocked(changeLog).mockRejectedValueOnce(Error("lost response"))
    .mockResolvedValueOnce({ row: log(a, today, { revision: b, count: 1 }), previous: null })
    .mockResolvedValueOnce({ error: "conflict" });
  await mount(<TodayRunner {...common} routines={[]} allHabits={[h]} />);
  await click(button("+1"));
  await click(button("Reintentar"));
  const calls = vi.mocked(changeLog).mock.calls;
  expect(calls[0][3]?.operationId).toBeTruthy();
  expect(calls[1][3]).toEqual(calls[0][3]);
  await click(button("Deshacer"));
  expect(calls[2][3]).toMatchObject({ undoOf: calls[0][3]?.operationId, expected: b });
  expect(document.body.textContent).toContain("otra sesión");
});

it("R19 · dos rutinas comparten un único cumplimiento diario", async () => {
  const h=habit(a);
  const period={valid_from:"2026-01-01",valid_until:null};
  const routines=["A","B"].map(id=>({...period,id,name:id,source_head:null,estimated:false,chain_time:null,
    steps:[{...period,habit_id:a,position:1}]}));
  await mount(<TodayRunner {...common} routines={routines} allHabits={[h]} logsByHabit={group([log(a)])} />);
  expect(document.body.textContent).toContain("1 / 1");
  expect(document.querySelectorAll("[data-chain-id]")).toHaveLength(2);
});

it("R21 · muestra Sin datos y oculta la variación cuando no hay días evaluables", async () => {
  await mount(<ReportsClient {...common} habits={[habit(a, { starts_on: today })]} />);
  expect(document.body.textContent).toContain("Sin datos");
  expect(document.querySelector('[data-testid="comparison"]')).toBeNull();
  expect(document.body.textContent).not.toContain(" pp");
});
