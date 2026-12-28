import { test, expect } from "@playwright/test";
test("inspect real and simulated responses, compare groups and review Markdown", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTitle("Open Traceora DevTools").click();
  const load = page.getByRole("button", { name: "Load users", exact: true });
  await load.click();
  await page.locator(".row").filter({ hasText: "HTTP 200" }).first().click();
  await expect(page.locator(".facts")).toContainText("window.fetch");
  await expect(
    page.getByText("Response preview", { exact: true }),
  ).toBeVisible();
  await page.getByTitle("Pin group for comparison").click();
  await page.getByText("Mock", { exact: true }).click();
  await page.getByLabel("Mock preset").selectOption("429");
  await page.getByLabel("Delay (ms)").fill("25");
  await page.getByText("Apply mock").click();
  await load.click();
  await page.locator(".row").filter({ hasText: "HTTP 429" }).first().click();
  await expect(page.locator(".facts")).toContainText("Mocked");
  await expect(page.locator(".comparison")).toContainText("HTTP 200");
  await expect(page.locator(".comparison")).toContainText("HTTP 429");
  await page.getByTitle("Review and export").click();
  await page.getByLabel("Report format").selectOption("Markdown");
  const md = await page.getByLabel("Report Markdown").inputValue();
  expect(md).toContain("429");
  expect(md).not.toContain("/api/users");
  const download = page.waitForEvent("download");
  await page.getByText("Download Markdown").click();
  expect((await download).suggestedFilename()).toMatch(/\.md$/);
  await page.getByTitle("Clear history").click();
  await expect(page.locator(".comparison")).toHaveCount(0);
});
test("database, render, console and performance details remain read-only in a report", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByTitle("Open Traceora DevTools").click();
  const events = [
    {
      type: "DATABASE_QUERY",
      metadata: { rowCount: 7, operation: "findMany" },
    },
    { type: "COMPONENT_RENDER", metadata: { changedProps: ["quantity"] } },
    { type: "CONSOLE_WARNING", metadata: { message: "Check totals" } },
    {
      type: "WEB_VITALS",
      metadata: { name: "LCP", rating: "good", value: 20 },
    },
  ].map((e, i) => ({ ...e, id: "e" + i, timestamp: i + 1, traceId: "one" }));
  await page.locator("input[type=file]").setInputFiles({
    name: "details.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ format: "traceora-report", version: 1, events }),
    ),
  });
  for (const [i, text] of [
    "findMany",
    "quantity",
    "Check totals",
    "good",
  ].entries()) {
    await page.locator(".waterfall button").nth(i).click();
    await expect(page.locator(".facts")).toContainText(text);
  }
  await page.getByLabel("Inspector view").selectOption({ label: "Database" });
  await expect(page.locator(".facts")).toContainText("findMany");
  await expect(page.getByText("Replay", { exact: true })).toHaveCount(0);
});
