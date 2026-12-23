import { test, expect, type Page, type APIRequestContext } from "@playwright/test";
import { isolated } from "./environment.mjs";

const api = isolated.NEXT_PUBLIC_SUPABASE_URL;
test.use({ serviceWorkers: "allow", viewport: { width: 360, height: 800 } });
async function prepare(page: Page, request: APIRequestContext) {
  await request.post(api + "/scenario", { data: { populated: true, versioned: true } });
  await page.goto("/login");
  await page.locator('[name="email"]').fill("test@example.com");
  await page.locator('[name="password"]').fill("test-pass");
  await page.locator('[name="password"]').press("Enter");
  await expect(page.getByRole("link", { name: /Agenda sin conexión/ })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.goto("/offline.html");
  await expect(page.locator("article")).toContainText("Leer");
}
test("R25 · diez incrementos, recarga y dos reconexiones sin duplicar", async ({
  page,
  request,
  context,
}) => {
  await prepare(page, request);
  await context.setOffline(true);
  await page.goto("/hoy");
  const add = page.getByRole("button", { name: "+1", exact: true });
  for (let i = 1; i <= 10; i++) {
    await add.click();
    await expect(page.getByText(i + (i === 1 ? " pendiente" : " pendientes"), { exact: true })).toBeVisible();
  }
  await page.reload();
  await expect(page.getByText("10 pendientes")).toBeVisible();
  await expect(page.locator("article")).toContainText("10 / 5");
  await page.screenshot({ path: "test-results/offline.png" });
  await context.setOffline(false);
  await expect(page.locator("#state")).toHaveText("Sincronizado", { timeout: 20000 });
  await context.setOffline(true);
  await page.reload();
  await context.setOffline(false);
  await expect(page.locator("#state")).toHaveText("Sincronizado");
  expect(await (await request.get(api)).json()).toMatchObject({ operations: 10, count: 10 });
});
test("R26 · compara el cambio local y protege la revisión remota", async ({ page, request, context }) => {
  await prepare(page, request);
  await context.setOffline(true);
  await page.getByRole("button", { name: "Hecho" }).click();
  await expect(page.getByText("1 pendiente")).toBeVisible();
  await request.post(api + "/rest/v1/rpc/apply_log_command", {
    headers: { authorization: "Bearer local-token" },
    data: {
      p_operation: crypto.randomUUID(),
      p_habit: "20000000-1111-4111-8111-111111111111",
      p_command: { kind: "increment", delta: 1 },
      p_day: new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" }),
    },
  });
  await context.setOffline(false);
  await expect(page.locator("#state")).toHaveText("Requiere atención");
  await expect(page.locator("aside")).toContainText("Servidor");
  await page.getByRole("button", { name: /Descartar cambios/ }).click();
  await expect(page.locator("article")).toContainText("1 / 5");
  expect(await (await request.get(api)).json()).toMatchObject({ operations: 1 });
});
test("R27 · dos pestañas comparten la cola y el cierre de sesión oculta la agenda", async ({
  page,
  request,
  context,
}) => {
  await prepare(page, request);
  const second = await context.newPage();
  await second.goto("/offline.html");
  await context.setOffline(true);
  await page.getByRole("button", { name: "+1" }).click();
  await expect(second.locator("article")).toContainText("1 / 5");
  await context.setOffline(false);
  await expect(second.locator("#state")).toHaveText("Sincronizado");
  await expect(second.getByRole("button", { name: "Deshacer" })).toBeVisible();
  expect(await (await request.get(api)).json()).toMatchObject({ operations: 1 });
  await page.goto("/ajustes");
  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page).toHaveURL(/login/);
  await expect(second.locator("article")).toHaveCount(0);
  await context.setOffline(true);
  await second.reload();
  await expect(second.getByText(/Abrí Hoy|Open Today/)).toBeVisible();
});

test("Reenvía el mismo identificador al perder la respuesta y permite deshacer", async ({
  page,
  request,
}) => {
  await prepare(page, request);
  const attempts: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/api/offline")) attempts.push(r.postDataJSON().write.operationId);
  });
  await page.evaluate(() => {
    const send = window.fetch.bind(window);
    window.fetch = async (...args) => {
      const response = await send(...args);
      if (response.url.endsWith("/api/offline") && response.ok) {
        window.fetch = send;
        throw new TypeError("Simulated network interruption after commit");
      }
      return response;
    };
  });
  await page.getByRole("button", { name: "+1" }).click();
  await expect.poll(() => attempts.length, { timeout: 15000 }).toBe(2);
  expect(attempts[0]).toBe(attempts[1]);
  await expect(page.locator("#state")).toHaveText("Sincronizado");
  expect(await (await request.get(api)).json()).toMatchObject({ operations: 1, count: 1 });
  await page.getByRole("button", { name: "Deshacer" }).click();
  await expect(page.locator("article")).toContainText("0 / 5");
  await expect(page.locator("#state")).toHaveText("Sincronizado");
  expect(await (await request.get(api)).json()).toMatchObject({ operations: 2 });
});
test("R27 · otra identidad pausa el envío y una actualización conserva la cola", async ({
  page,
  request,
  context,
}) => {
  await prepare(page, request);
  await context.setOffline(true);
  await page.getByRole("button", { name: "+1" }).click();
  await expect(page.getByText("1 pendiente")).toBeVisible();
  await request.post(api + "/identity", { data: { other: true } });
  await context.setOffline(false);
  await expect(page.locator("#state")).toHaveText("Requiere atención");
  expect(await (await request.get(api)).json()).toMatchObject({ operations: 0 });
  await page.evaluate(async () => {
    await caches.open("other-app");
    await caches.open("habits-static-v1");
    await navigator.serviceWorker.register("/sw.js?update=1");
  });
  await expect.poll(() => page.evaluate(() => caches.keys())).not.toContain("habits-static-v1");
  expect(await page.evaluate(() => caches.keys())).toContain("other-app");
  await expect(page.getByText("1 pendiente")).toBeVisible();
  await request.post(api + "/identity", { data: { other: false } });
  await page.reload();
  await expect(page.locator("#state")).toHaveText("Sincronizado");
  expect(await (await request.get(api)).json()).toMatchObject({ operations: 1, count: 1 });
});

test("R26 · deshacer una revisión antigua conserva el cambio posterior", async ({
  page,
  request,
  context,
}) => {
  await prepare(page, request);
  await page.getByRole("button", { name: "+1" }).click();
  await expect(page.getByRole("button", { name: "Deshacer" })).toBeVisible();
  await expect(page.locator("#state")).toHaveText("Sincronizado");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Deshacer" }).click();
  await expect(page.getByText("1 pendiente")).toBeVisible();
  await request.post(api + "/rest/v1/rpc/apply_log_command", {
    headers: { authorization: "Bearer local-token" },
    data: {
      p_operation: crypto.randomUUID(),
      p_habit: "20000000-1111-4111-8111-111111111111",
      p_command: { kind: "increment", delta: 1 },
      p_day: new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" }),
    },
  });
  await context.setOffline(false);
  await expect(page.locator("#state")).toHaveText("Requiere atención");
  await expect(page.locator("aside")).toContainText("Servidor");
  await page.getByRole("button", { name: /Descartar cambios/ }).click();
  await expect(page.locator("article")).toContainText("2 / 5");
  expect(await (await request.get(api)).json()).toMatchObject({ operations: 2, count: 2 });
});
