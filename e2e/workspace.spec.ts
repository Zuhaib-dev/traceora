import { test, expect, type Page } from "@playwright/test";
async function open(page: Page) {
  await page.goto("/");
  await page.getByTitle("Open Traceora DevTools").click();
  await expect(page.locator(".panel")).toBeVisible();
}
async function report(page: Page, count: number, grouped = false) {
  const events = Array.from({ length: count }, (_, i) => ({
    id: "evt_" + i,
    type: "USER_INTERACTION",
    timestamp: 1700000000000 + i,
    source: "Task " + i + " " + (i === 0 ? "LongLabel".repeat(70) : ""),
    traceId: grouped ? "trace_all" : undefined,
  }));
  await page.locator("input[type=file]").setInputFiles({
    name: "large.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: "traceora-report",
        version: 1,
        createdAt: new Date().toISOString(),
        eventCount: count,
        events,
      }),
    ),
  });
  await expect(page.getByText("Go live", { exact: true })).toBeVisible();
}
test("dock, split, theme and resize persist without storing searches", async ({
  page,
}) => {
  await open(page);
  const settings = page.getByTitle("Panel settings");
  await settings.click();
  await page.getByLabel("Color theme").selectOption("light");
  await page.getByLabel("Dock position").selectOption("right");
  await page.keyboard.press("Escape");
  await expect(settings).toBeFocused();
  const divider = page.getByRole("separator", { name: "Event list width" });
  await divider.press("ArrowRight");
  await expect(divider).toHaveAttribute("aria-valuenow", "45");
  const edge = page.getByRole("separator", { name: "Panel width" });
  const rect = (await edge.boundingBox())!;
  await page.mouse.move(rect.x + 3, rect.y + 50);
  await page.mouse.down();
  await page.mouse.move(rect.x - 77, rect.y + 50);
  await page.mouse.up();
  await expect(edge).toHaveAttribute("aria-valuenow", "800");
  await page.getByLabel("Search events").fill("private search");
  await page.goto("/orders");
  await expect(page.locator(".shell")).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".shell")).toHaveAttribute("data-dock", "right");
  await expect(edge).toHaveAttribute("aria-valuenow", "800");
  await expect(divider).toHaveAttribute("aria-valuenow", "45");
  await expect(page.getByLabel("Search events")).toHaveValue("");
  await settings.click();
  await page.getByLabel("Dock position").selectOption("bottom");
  await page.getByLabel("Color theme").selectOption("system");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator(".panel")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await settings.click();
  const height = page.getByRole("separator", { name: "Panel height" });
  await height.press("ArrowUp");
  await expect(height).toHaveAttribute("aria-valuenow", "476");
});
test("keyboard crosses a 5000 group window and filters without changing host focus", async ({
  page,
}) => {
  await open(page);
  await report(page, 5000);
  const rows = page.locator(".row");
  await expect(rows.first()).toContainText("Task 4999");
  expect(await rows.count()).toBeLessThan(30);
  await rows.first().press("End");
  await expect(rows.last()).toBeFocused();
  await rows.last().press("Enter");
  await expect(page.locator(".heading")).toContainText("Task 0 ");
  await page.keyboard.press("/");
  const search = page.getByLabel("Search events");
  await expect(search).toBeFocused();
  await search.fill("id:evt_4321");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Task 4321");
  await search.press("Escape");
  await expect(rows.first()).toContainText("Task 4999");
  await search.press("Escape");
  await expect(page.getByTitle("Open Traceora DevTools")).toBeFocused();
});
test("mobile waterfall stays bounded, returns focus and contains long data", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 660 });
  await open(page);
  await report(page, 1000, true);
  await page.locator(".row").click();
  await expect(page.getByTitle("Back to events")).toBeFocused();
  const steps = page.locator(".waterfall button");
  expect(await steps.count()).toBeLessThan(30);
  await steps.first().press("End");
  await steps.last().press("Enter");
  await expect(page.locator(".inspector pre")).toContainText("Task 999");
  for (const selector of [".panel", ".inspector", ".waterfall", "header"])
    expect(
      await page
        .locator(selector)
        .evaluate((e) => e.scrollWidth <= e.clientWidth),
    ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator(".row")).toBeFocused();
});
test("stop capture bypasses fetch and XHR tracing until restarted", async ({
  page,
}) => {
  await open(page);
  const settings = page.getByTitle("Panel settings");
  await settings.click();
  await page.getByText("Stop capture", { exact: true }).click();
  await settings.click();
  await page.getByTitle("Clear history").click();
  for (const method of ["fetch", "xhr"]) {
    const request = page.waitForRequest("**/api/users");
    await page.evaluate(async (method) => {
      if (method === "fetch") await fetch("/api/users");
      else
        await new Promise<void>((resolve) => {
          const x = new XMLHttpRequest();
          x.open("GET", "/api/users");
          x.onloadend = () => resolve();
          x.send();
        });
    }, method);
    expect((await request).headers()["x-traceora-traceid"]).toBeUndefined();
  }
  expect(
    await page.evaluate(() => window.__traceora_emitter!.getAll()),
  ).toEqual([]);
  await settings.click();
  await page.getByText("Start capture", { exact: true }).click();
  await settings.click();
  await page.evaluate(async () => {
    await fetch("/api/users");
  });
  await expect(
    page.locator(".row").filter({ hasText: "HTTP 200" }),
  ).toBeVisible();
});
