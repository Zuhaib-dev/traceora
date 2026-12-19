import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 20000,
  use: {
    launchOptions: { executablePath: process.env.TRACEORA_CHROMIUM },
    baseURL: "http://127.0.0.1:5198",
    viewport: { width: 1360, height: 850 },
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command: "node --import tsx src/index.ts",
      cwd: "examples/express-server",
      port: 4000,
    },
    {
      command:
        "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5198 --strictPort",
      cwd: "examples/react-vite",
      port: 5198,
    },
    {
      command:
        "node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4198 --strictPort",
      cwd: "examples/react-vite",
      port: 4198,
    },
  ],
});
