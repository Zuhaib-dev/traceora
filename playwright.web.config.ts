import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./web-tests",
  workers: 1,
  timeout: 45000,
  use: {
    launchOptions: { executablePath: process.env.TRACEORA_CHROMIUM },
    baseURL: "http://127.0.0.1:3192",
    viewport: { width: 1360, height: 900 },
    screenshot: "only-on-failure",
  },
  webServer: {
    cwd: "apps/web",
    command:
      "node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3192",
    url: "http://127.0.0.1:3192/docs",
  },
});
