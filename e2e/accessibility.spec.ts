import { test, expect } from "@playwright/test";
import { isolated } from "./environment.mjs";

test.use({ reducedMotion: "reduce", colorScheme: "light", viewport: { width: 360, height: 800 } });
test.beforeEach(async ({ page, request }) => {
  await request.post(isolated.NEXT_PUBLIC_SUPABASE_URL + "/scenario", {
    data: { populated: true, versioned: true },
  });
  await page.goto("/login");
  await page.locator("[name=email]").fill("test@example.com");
  await page.locator("[name=password]").fill("test-pass");
  await page.locator("[name=password]").press("Enter");
  await expect(page.getByRole("button", { name: "Día anterior" })).toBeVisible();
});

test("R28 · teclado y cierre de una capa por Escape", async ({ page }) => {
  await page.goto("/habitos");
  const open = page.getByRole("button", { name: "Nuevo hábito" });
  await open.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Nuevo hábito" });
  await expect(dialog.getByRole("heading")).toBeFocused();
  const trigger = dialog.getByRole("button", { name: /Categoría,/ });
  await trigger.press("Enter");
  await expect(dialog.getByRole("combobox")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(dialog.getByRole("option").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeFocused();
});

test("R29 · idioma, tema y cuatro anchos", async ({ page }) => {
  test.setTimeout(60000);
  for (const lang of ["es", "en"]) {
    if (lang === "en") await page.getByRole("button", { name: "Change to English" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    for (const theme of ["light", "dark"]) {
      const dark = theme === "dark";
      if ((await page.locator("html").evaluate((el) => el.classList.contains("dark"))) !== dark) {
        await page.getByRole("button", { name: /Cambiar a modo|Switch to .* mode/ }).click();
      }
      for (const path of ["hoy", "habitos", "informes", "ajustes"]) {
        await page.goto("/" + path);
        await expect(page.locator("html")).toHaveAttribute("lang", lang);
        await expect(page.locator("main")).toBeVisible();
        expect(await page.locator("html").evaluate((el) => el.classList.contains("dark"))).toBe(dark);
        if (path === "hoy")
          await expect(page.getByRole("link", { name: /Agenda sin conexión|Offline agenda/ })).toBeVisible();
        for (const width of [360, 390, 768, 1440]) {
          await page.setViewportSize({ width, height: 800 });
          await page.evaluate(
            () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
          );
          expect
            .soft(
              await page.evaluate(() => document.documentElement.scrollWidth),
              [lang, theme, path, width].join(" "),
            )
            .toBeLessThanOrEqual(width);
          if (path === "hoy" && theme === (lang === "es" ? "light" : "dark"))
            await page.screenshot({ path: "test-results/" + lang + width + ".png" });
        }
      }
    }
  }
});

test("Cambiar el día y el intervalo consulta los datos de destino", async ({ page }) => {
  await page.getByRole("button", { name: "Día anterior" }).click();
  await expect(page).toHaveURL(/fecha=/);
  await page.getByRole("button", { name: "Día siguiente", disabled: false }).click();
  await expect(page).toHaveURL(/\/hoy$/);
  await page.goto("/informes");
  await page.getByLabel("Periodo", { exact: true }).selectOption("7");
  await expect(page).toHaveURL(/range=7/);
  await expect(page.getByLabel("Periodo", { exact: true })).toHaveValue("7");
});
