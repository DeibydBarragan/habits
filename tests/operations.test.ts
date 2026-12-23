import { beforeEach, expect, it, vi } from "vitest";
import { createClient } from "@/lib/supabase/server";
import { createHabit, deleteHabit, updateHabit, updateChainMetadata } from "@/actions/habits";
import { deleteCategory, updateCategory } from "@/actions/categories";
import { deleteAccount, resetStreaks, updateProfile } from "@/actions/account";
import { parseHabit } from "@/lib/domain/validation";
import { a, b, owner } from "./fixtures";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

function form(values: Record<string, string> = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({ name: " Leer ", ...values })) data.set(key, value);
  return data;
}

const getUser = vi.fn();
const single = vi.fn();
const db = {
  auth: { getUser },
  from: vi.fn().mockReturnThis(),
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  insert: vi.fn().mockReturnThis(),
  update: vi.fn().mockReturnThis(),
  delete: vi.fn().mockReturnThis(),
  rpc: vi.fn(),
  single,
};

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: owner } }, error: null });
  single.mockResolvedValue({ data: { id: a }, error: null });
  vi.mocked(createClient).mockResolvedValue(db as unknown as Awaited<ReturnType<typeof createClient>>);
});

it("R11 · no intenta mutaciones sin sesión", async () => {
  getUser.mockResolvedValue({ data: { user: null }, error: null });
  const results = await Promise.all([
    deleteHabit(a), updateHabit(a, form()), updateCategory(b, form()),
    updateProfile(form()), deleteAccount(), resetStreaks(), deleteCategory(b),
  ]);
  for (const result of results) expect(result).toEqual({ error: "auth" });
  expect(db.from).not.toHaveBeenCalled();
  expect(db.rpc).not.toHaveBeenCalled();
});

it("R11 · cero filas o permiso denegado no confirman el cambio", async () => {
  single.mockResolvedValue({ data: null, error: null });
  expect(await updateProfile(form())).toEqual({ error: "saveFail" });
  expect(await updateHabit(a, form())).toEqual({ error: "saveFail" });
  expect(await deleteCategory(b)).toEqual({ error: "removeFail" });
  single.mockResolvedValue({ data: null, error: { code: "42501", message: "denied" } });
  expect(await deleteHabit(a)).toEqual({ error: "removeFail" });
  expect(db.eq).toHaveBeenCalledWith("user_id", owner);
  expect(db.eq).toHaveBeenCalledWith("id", owner);
});

it("R11 · falla al comprobar una referencia ajena y no escribe", async () => {
  single.mockResolvedValue({ data: null, error: { code: "PGRST116" } });
  expect(await createHabit(form({ next_habit_id: b }))).toEqual({ error: "saveFail" });
  expect(await updateHabit(a, form({ category_id: b }))).toEqual({ error: "needCategory" });
  expect(db.eq).toHaveBeenCalledWith("user_id", owner);
  expect(db.insert).not.toHaveBeenCalled();
  expect(db.update).not.toHaveBeenCalled();
});

it("R11 · alta y edición normalizan igual y bloquean los ciclos", async () => {
  const data = form({ days_active: "2,4", color: "#16a34a", category_id: "" });
  expect(await createHabit(data)).toEqual({ ok: true });
  expect(await updateHabit(a, data)).toEqual({ ok: true });
  const values = db.update.mock.calls[0][0];
  expect(values).toMatchObject({ name: "Leer", color: "#16A34A", days_active: [2, 4], category_id: null });
  expect(db.insert).toHaveBeenCalledWith({ ...values, user_id: owner });
  single.mockResolvedValueOnce({ data: { next_habit_id: a }, error: null });
  expect(await updateHabit(a, form({ next_habit_id: b }))).toEqual({ error: "cycle" });
  expect(db.update).toHaveBeenCalledTimes(1);
});

it("2.2 · rechaza días, horas, identificadores y contadores ambiguos", async () => {
  for (const days_active of ["0", "2,2", "2,8", "", "1.5"]) {
    expect(parseHabit(form({ days_active })).success).toBe(false);
  }
  const item = { id: "c", name: "Agua", target_count: 8 };
  for (const counters of ["{", "null", "{}", JSON.stringify([item, item])]) {
    expect(parseHabit(form({ tracking_mode: "count", counters })).success).toBe(false);
  }
  expect(await updateHabit("", form())).toEqual({ error: "saveFail" });
  expect(await updateChainMetadata(a, "Rutina", "24:01")).toEqual({ error: "saveFail" });
  expect(db.from).not.toHaveBeenCalled();
  expect(await updateChainMetadata(a, "Rutina", "09:15")).toEqual({ ok: true });
});

it("R19 · editar sin categoría conserva el valor vacío", async ()=>{
  expect(await updateHabit(a,form({category_id:""}))).toEqual({ok:true});
  expect(db.update).toHaveBeenCalledWith(expect.objectContaining({category_id:null}));
});
