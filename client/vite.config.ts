import { execFileSync } from "node:child_process";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

function buildVersion() {
  const date = new Date().toISOString().slice(0, 10);
  const commit = execFileSync("git", ["rev-parse", "--short=7", "HEAD"], { encoding: "utf8" }).trim();
  return `${date}+${commit}`;
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(buildVersion()) },
  plugins: [react()],
  server: { proxy: { "/api": "http://localhost:3000" } },
  test: { environment: "jsdom", setupFiles: "./src/test/setup.ts" }
});
