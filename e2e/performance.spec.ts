import { test, expect } from "@playwright/test";
import { isolated } from "./environment.mjs";
const api = isolated.NEXT_PUBLIC_SUPABASE_URL;
test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
for (const size of [10, 50])
  for (const days of [30, 450]) {
    test("R30 · " + size + " hábitos y " + days + " días", async ({ page, request }) => {
      await request.post(api + "/scenario", { data: { populated: true, versioned: true, size, days } });
      await page.goto("/login");
      await page.locator("[name=email]").fill("test@example.com");
      await page.locator("[name=password]").fill("test-pass");
      await page.locator("[name=password]").press("Enter");
      const add = page.getByRole("button", { name: "+1", exact: true }).first();
      await expect(add).toBeVisible();
      await page.waitForLoadState("networkidle");
      await request.post(api + "/metrics");
      await page.goto("/hoy");
      await expect(page.getByRole("link", { name: /Agenda sin conexión/ })).toBeVisible();
      const timing = await page.evaluate(() => {
        const n = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
        return { bytes: n.encodedBodySize, html: n.decodedBodySize, load: Math.round(n.loadEventEnd) };
      });
      const metrics = await (await request.get(api + "/metrics")).json();
      expect(metrics).toMatchObject({ pages: 1, rows: 0 });
      const start = Date.now();
      await add.click();
      await expect(page.getByRole("button", { name: /Deshacer/ })).toBeVisible();
      console.log("R30", JSON.stringify({ size, days, ...timing, ...metrics, save: Date.now() - start }));
    });
  }
