import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { isolated } from "./environment.mjs";

const build = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build"], {
  stdio: "inherit", env: { ...process.env, ...isolated },
});
if (build.status !== 0) process.exit(build.status ?? 1);
writeFileSync(".next/isolated-build", readFileSync(".next/BUILD_ID"));
