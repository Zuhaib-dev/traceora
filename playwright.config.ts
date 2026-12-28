import { resolve } from "node:path";
const project = resolve("e2e");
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
      env: { TRACEORA_CONNECTED: "1", TRACEORA_PROJECT: project },
      cwd: "examples/express-server",
      port: 4000,
    },
    {
      command:
        "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5198 --strictPort",
      cwd: "examples/react-vite",
      env: {
        TRACEORA_PROJECT: project,
        TRACEORA_ORIGIN: "http://127.0.0.1:5198",
        VITE_TRACEORA_CONNECTED: "1",
      },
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
