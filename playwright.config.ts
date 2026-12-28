import { resolve } from "node:path";
const project = resolve("e2e");
import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  workers: 1,
  timeout: 20000,
  use: {
    launchOptions: { executablePath: process.env.TRACEORA_CHROMIUM },
    baseURL: "http://127.0.0.1:15198",
    viewport: { width: 1360, height: 850 },
    screenshot: "only-on-failure",
  },
  webServer: [
    {
      command: "node --import tsx src/index.ts",
      env: {
        TRACEORA_CONNECTED: "1",
        TRACEORA_PROJECT: project,
        TRACEORA_API_PORT: "14000",
      },
      cwd: "examples/express-server",
      port: 14000,
    },
    {
      command:
        "node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 15198 --strictPort",
      cwd: "examples/react-vite",
      env: {
        TRACEORA_PROJECT: project,
        TRACEORA_API_PORT: "14000",
        TRACEORA_ORIGIN: "http://127.0.0.1:15198",
        VITE_TRACEORA_CONNECTED: "1",
      },
      port: 15198,
    },
    {
      command:
        "node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 14198 --strictPort",
      cwd: "examples/react-vite",
      port: 14198,
    },
  ],
});
