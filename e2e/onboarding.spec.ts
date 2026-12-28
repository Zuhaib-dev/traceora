import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
test("CLI setup captures a first request and rolls back the exact entry", async ({
  page,
}) => {
  // Use the playground's installed packages, without changing its own entry.
  const root = mkdtempSync(join(resolve("examples/react-vite"), "onboarding-"));
  const entry = join(root, "main.jsx");
  const original = `import React from 'react';
import {createRoot} from 'react-dom/client';
createRoot(document.getElementById('root')).render(<button onClick={()=>fetch('/api/users')}>First request</button>);`;
  const cli = (cmd: string) =>
    execFileSync(
      process.execPath,
      ["scripts/traceora.mjs", cmd, root, "--apply"],
      { encoding: "utf8" },
    );
  const require = createRequire(resolve("examples/react-vite/package.json"));
  const { createServer } = await import(require.resolve("vite"));
  const server = await createServer({
    root,
    resolve: { dedupe: ["react", "react-dom"] },
    configFile: false,
    cacheDir: join(root, ".vite"),
    server: { host: "127.0.0.1", port: 15199, hmr: false },
    optimizeDeps: { include: ["react", "react-dom/client", "@traceora/react"] },
  });
  try {
    writeFileSync(
      join(root, "package.json"),
      JSON.stringify({
        dependencies: { react: "*", "react-dom": "*", "@traceora/react": "*" },
      }),
    );
    writeFileSync(entry, original);
    writeFileSync(
      join(root, "index.html"),
      '<div id="root"></div><script type="module" src="./main.jsx"></script>',
    );
    expect(cli("setup")).toContain("Applied");
    await server.listen();
    await page.route("**/api/users", (route) => route.fulfill({ json: [] }));
    await page.goto(server.resolvedUrls.local[0]);
    await expect(page.getByTitle("Open Traceora DevTools")).toBeVisible();
    await page.getByRole("button", { name: "First request" }).click();
    await page.getByTitle("Open Traceora DevTools").click();
    await page.getByRole("button", { name: "Network", exact: true }).click();
    await expect(
      page.locator(".row").filter({ hasText: "HTTP 200" }),
    ).toBeVisible();
    cli("rollback");
    expect(readFileSync(entry, "utf8")).toBe(original);
  } finally {
    await server.close();
    rmSync(root, { recursive: true, force: true });
  }
});
