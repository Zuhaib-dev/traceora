import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const axePath = createRequire(resolve("package.json")).resolve(
  "axe-core/axe.min.js",
);
async function audit(page: Page) {
  await page.addScriptTag({ path: axePath });
  const issues = await page.evaluate(async () => {
    const { axe } = window as unknown as { axe: typeof import("axe-core") };
    const result = await axe.run(document.querySelector("[data-traceora]")!, {
      runOnly: {
        type: "tag",
        values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
      },
    });
    return result.violations.map((v) => [
      v.id,
      v.nodes.map((n) => [n.target, n.failureSummary]),
    ]);
  });
  expect(issues).toEqual([]);
}
test("offline report review is keyboard accessible and keeps private data local", async ({
  page,
  context,
  browserName,
}) => {
  const external: string[] = [];
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "127.0.0.1") return route.continue();
    external.push(url.origin);
    return route.abort();
  });
  await page.goto("/");
  await page.getByTitle("Open Traceora DevTools").press("Enter");
  await page.getByRole("button", { name: "Load users", exact: true }).click();
  await expect(page.locator("output")).toHaveText("HTTP 200");
  await page.getByRole("button", { name: "Network", exact: true }).click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Network", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== "127.0.0.1") external.push(url.origin);
    return route.abort("internetdisconnected");
  });
  await page.locator("input[type=file]").setInputFiles({
    name: "checkout.json",
    mimeType: "application/json",
    buffer: readFileSync("compatibility/0.5.2/checkout.json"),
  });
  await expect(page.locator(".status")).toHaveText("Report");
  await expect(page.locator(".row")).toContainText("HTTP 400");
  if (browserName === "chromium") await audit(page);
  const review = page.getByTitle("Review and export");
  await review.press("Enter");
  const format = page.getByLabel("Report format");
  await expect(format).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(
    page.getByRole("button", { name: "Download JSON" }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(format).toBeFocused();
  await expect(page.getByLabel("Report JSON")).not.toHaveValue(
    /replayConfig|127\.0\.0\.1|Checkout.tsx/,
  );
  const json = page.getByLabel("Report JSON");
  const reviewed = JSON.parse(await json.inputValue());
  reviewed.events = reviewed.events.slice(0, 1);
  reviewed.eventCount = 1;
  await json.fill(JSON.stringify(reviewed));
  await format.selectOption("Markdown");
  await format.selectOption("JSON");
  await expect(json).toHaveValue(JSON.stringify(reviewed));
  await page.keyboard.press("Escape");
  await expect(review).toBeFocused();
  await page.getByTitle("Panel settings").click();
  await page.getByLabel("Color theme").selectOption("light");
  await page.keyboard.press("Escape");
  if (browserName === "chromium") await audit(page);
  await page.setViewportSize({ width: 375, height: 680 });
  await expect(page.locator(".inspector")).toBeHidden();
  await page.locator(".row").press("Enter");
  await expect(page.getByTitle("Back to events")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator(".row")).toBeFocused();
  expect(external).toEqual([]);
});
test("clear invalidates the paused view, pin and export draft", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTitle("Open Traceora DevTools").click();
  await page.getByRole("button", { name: "Load users", exact: true }).click();
  await page.locator(".row").filter({ hasText: "HTTP 200" }).first().click();
  await page.getByTitle("Pin group for comparison").click();
  await page.getByTitle("Pause timeline").click();
  await page.getByTitle("Review and export").click();
  await expect(page.getByLabel("Report JSON")).toBeVisible();
  await page.evaluate(() => window.__traceora_emitter!.clear());
  await expect(page.locator(".row")).toHaveCount(0);
  await expect(page.locator(".review,.comparison")).toHaveCount(0);
  await page.getByTitle("Resume timeline").click();
  await page.evaluate(() =>
    window.__traceora_emitter!.emit({ type: "APP_START", source: "new" }),
  );
  await expect(page.locator(".row")).toContainText("new");
  await expect(page.locator(".comparison")).toHaveCount(0);
});
test("production skips panel downloads, storage and trace propagation", async ({
  page,
}) => {
  const assets: string[] = [];
  page.on("request", (r) => assets.push(r.url()));
  await page.route("**/api/users", (route) => route.fulfill({ json: [] }));
  await page.goto("http://127.0.0.1:14198/");
  const pending = page.waitForRequest("**/api/users");
  await page.getByRole("button", { name: "Load users", exact: true }).click();
  expect(
    Object.keys((await pending).headers()).filter((h) =>
      h.startsWith("x-traceora"),
    ),
  ).toEqual([]);
  await expect(page.locator("output")).toHaveText("HTTP 200");
  expect(assets.filter((u) => /\/Panel-|__traceora/i.test(u))).toEqual([]);
  expect(
    await page.evaluate(() =>
      Object.keys(sessionStorage).filter((k) => k.startsWith("traceora:")),
    ),
  ).toEqual([]);
});

test("10,000 live events remain searchable with bounded rows", async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== "chromium", "Chromium reference timing");
  await page.goto("/__traceora_load");
  await page.getByTitle("Open Traceora DevTools").click();
  await page.evaluate(() => {
    const emitter = window.__traceora_emitter!;
    emitter.clear();
    for (let i = 0; i < 10000; i++)
      emitter.record({
        id: "load-" + i,
        type: i % 2 ? "COMPONENT_RENDER" : "NETWORK_RESPONSE",
        timestamp: 100 + i,
        source: "Task " + i,
        metadata:
          i % 2
            ? { durationMs: 3 }
            : { status: i % 8 ? 200 : 400, method: "GET" },
      });
  });
  await expect(page.locator(".panel footer")).toContainText("10000 events");
  const times = await page.getByLabel("Search events").evaluate(async (el) => {
    const input = el as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!;
    const values = [];
    for (let i = 0; i < 24; i++) {
      const start = performance.now();
      setter.call(
        input,
        ["id:load-100", "status:4xx", "type:COMPONENT_RENDER", "Task 99"][
          i % 4
        ],
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      values.push(performance.now() - start);
    }
    return values.slice(4).sort((a, b) => a - b);
  });
  console.log("10k search input to second frame p95 (ms)", times[18]);
  expect(await page.locator(".row").count()).toBeLessThan(32);
  await page.getByLabel("Search events").fill("id:load-100");
  await expect(page.locator(".row")).toHaveCount(1);
  await expect(page.locator(".row")).toContainText("Task 100");
});
