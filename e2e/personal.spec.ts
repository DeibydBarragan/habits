import { test, expect, type Page } from "@playwright/test";
import { isolated } from "./environment.mjs";
const api = isolated.NEXT_PUBLIC_SUPABASE_URL;
test.use({ viewport: { width: 360, height: 800 }, reducedMotion: "reduce" });
async function enter(page: Page) {
  await page.goto("/login");
  await page.locator("[name=email]").fill("test@example.com");
  await page.locator("[name=password]").fill("test-pass");
  await page.locator("[name=password]").press("Enter");
}
test.beforeEach(async ({ page, request }) => {
  await request.post(api + "/scenario", { data: { populated: true, versioned: true } });
  await enter(page);
  await expect(page).toHaveURL(/\/hoy$/);
});

test("Plantilla de lectura · reutiliza Leer y permite omitir pasos", async ({ page, request }) => {
  await page.goto("/habitos");
  await page.getByRole("button", { name: "Nueva rutina" }).click();
  const modal = page.getByRole("dialog");
  await modal.getByText("Empezar con una plantilla").click();
  await modal.getByRole("button", { name: "Lectura" }).click();
  await expect(modal.getByRole("combobox", { name: "Leer", exact: true })).toHaveValue(
    "20000000-1111-4111-8111-111111111111",
  );
  await modal.getByRole("combobox", { name: "Anotar una idea" }).selectOption("");
  await page.screenshot({ path: "test-results/plantilla.png" });
  await modal.getByRole("button", { name: "Añadir pasos elegidos" }).click();
  await modal.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(modal).toHaveCount(0);
  expect((await (await request.get(api)).json()).lastSteps).toEqual([
    { name: "Elegir un libro" },
    { id: "20000000-1111-4111-8111-111111111111" },
  ]);
});
test("Preferencias en una segunda sesión y accesos rápidos", async ({ page, browser }) => {
  await page.goto("/ajustes");
  await page.getByLabel("Al iniciar sesión").selectOption("habitos");
  await page.getByLabel("Accesos rápidos en Hoy").check();
  await page.getByLabel("Mostrar plantillas").uncheck();
  await page.getByRole("button", { name: "Guardar preferencias" }).click();
  await expect(page.getByText("Preferencias guardadas")).toBeVisible();
  const other = await browser.newPage({
    baseURL: isolated.NEXT_PUBLIC_SITE_URL,
    timezoneId: "America/Bogota",
  });
  try {
    await enter(other);
    await expect(other).toHaveURL(/\/habitos$/);
    await other.goto("/hoy");
    await other.getByRole("link", { name: "Nueva rutina" }).click();
    await expect(other.getByRole("dialog")).toBeVisible();
    await expect(other.getByText("Empezar con una plantilla")).toHaveCount(0);
  } finally {
    await other.close();
  }
});
async function download(page: Page, name: RegExp) {
  const wait = page.waitForEvent("download");
  await page.getByRole("button", { name }).click();
  const stream = await (await wait).createReadStream();
  let body = "";
  for await (const chunk of stream) body += chunk.toString();
  return body;
}
test("Notas · conflicto entre pestañas, JSON opcional e iCalendar privado", async ({ page, context }) => {
  await page.getByRole("button", { name: /Nota privada/ }).click();
  const field = page.getByRole("textbox", { name: /Nota privada/ });
  await field.fill("Solo para mí");
  await page.getByRole("button", { name: "Guardar nota" }).click();
  await expect(page.getByText("Guardada", { exact: true })).toBeVisible();
  const other = await context.newPage();
  await other.goto("/hoy");
  await other.getByRole("button", { name: /Nota privada/ }).click();
  const copy = other.getByRole("textbox", { name: /Nota privada/ });
  await expect(copy).toHaveValue("Solo para mí");
  await field.fill("Versión nueva");
  await page.getByRole("button", { name: "Guardar nota" }).click();
  await expect(page.getByText("Guardada", { exact: true })).toBeVisible();
  await copy.fill("Edición antigua");
  await other.getByRole("button", { name: "Guardar nota" }).click();
  await expect(other.getByText(/No se guardó/)).toBeVisible();
  await other.close();
  await page.goto("/ajustes");
  const file = await download(page, /Descargar calendario/);
  expect(file).toContain("SUMMARY:Leer");
  expect(file).not.toContain("Versión nueva");
  expect(JSON.parse(await download(page, /Descargar todo/))).not.toHaveProperty("notes");
  await page.getByLabel("Incluir notas privadas").check();
  expect(JSON.parse(await download(page, /Descargar todo/)).notes[0].body).toBe("Versión nueva");
});

test("La sugerencia no modifica el aviso hasta aceptarla y guardar", async ({ page, request }) => {
  await request.post(api + "/scenario", { data: { populated: true, versioned: true, adaptive: true } });
  await page.goto("/habitos");
  await page.getByRole("button", { name: "Programar Leer" }).click();
  await page.getByRole("button", { name: "Consultar horario sugerido" }).click();
  const apply = page.getByRole("button", { name: "Usar esta hora al guardar" });
  await expect(apply).toBeVisible();
  const time = page.locator("input[name=time]");
  await expect(time).toHaveValue("10:00");
  await apply.click();
  await expect(time).toHaveValue("08:00");
  expect((await (await request.get(api)).json()).time).toBe("10:00");
  await page.getByRole("button", { name: "Guardar programación" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await (await request.get(api)).json()).time).toBe("08:00");
});
