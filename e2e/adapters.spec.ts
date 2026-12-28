import { test, expect } from "@playwright/test";
test("cache and store inspectors focus the matching step and show only observed state", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTitle("Open Traceora DevTools").click();
  await page.evaluate(() => {
    const trace = window.__traceora_emitter!.startTrace("checkout");
    trace.emit({
      type: "STATE_CHANGE",
      metadata: {
        adapter: "tanstack",
        cacheKind: "query",
        cacheId: "cache-2",
        stage: "retry",
        attempt: 2,
      },
    });
    trace.emit({
      type: "STATE_CHANGE",
      metadata: {
        adapter: "zustand",
        stage: "rollback",
        prevState: { quantity: 4 },
        nextState: { quantity: 1 },
      },
    });
  });
  const view = page.getByLabel("Inspector view");
  await view.selectOption("cache");
  await expect(page.locator(".facts")).toContainText("cache-2");
  await expect(page.locator(".facts")).toContainText("retry");
  await page.getByLabel("Search events").fill("tanstack");
  await expect(page.locator(".row")).toHaveCount(1);
  await view.selectOption("stores");
  await expect(page.locator(".facts")).toContainText("rollback");
  await expect(page.locator(".change del")).toHaveText("4");
  await expect(page.locator(".change ins")).toHaveText("1");
});
