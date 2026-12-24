import { defineConfig } from "@playwright/test";
import { readFileSync } from "node:fs";
import { isolated } from "./e2e/environment.mjs";

if (!readFileSync(".next/BUILD_ID").equals(readFileSync(".next/isolated-build"))) {
  throw new Error("Run npm run build:e2e first");
}

export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  use: {
    baseURL: isolated.NEXT_PUBLIC_SITE_URL,
    serviceWorkers: "block",
    timezoneId: "America/Bogota",
  },
  webServer: [
    { command: "node e2e/supabase.mjs", url: isolated.NEXT_PUBLIC_SUPABASE_URL },
    { command: `npm run start -- -H 127.0.0.1 -p ${new URL(isolated.NEXT_PUBLIC_SITE_URL).port}`, url: isolated.NEXT_PUBLIC_SITE_URL, env: isolated },
  ],
});
