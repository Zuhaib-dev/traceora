import { test, expect, type Page } from "@playwright/test";
import { resolve } from "node:path";
import { startCollector } from "../packages/node/src";
const project = resolve("e2e");
test.skip(process.platform === "win32", "Requires a Unix socket");
async function pair(page: Page, code: string) {
  await page.getByRole("button", { name: "Connect collector" }).click();
  await page.getByLabel("Collector code").fill(code);
  await page.getByRole("button", { name: "Pair", exact: true }).click();
  await expect(
    page.getByText("Local · Connected", { exact: true }),
  ).toBeVisible();
}
test("pair, deduplicate headers, receive late SQLite, clear, disconnect and revoke", async ({
  page,
}) => {
  const collector = await startCollector(project);
  try {
    const calls: string[] = [];
    page.on("request", (req) => {
      if (req.url().includes("/__traceora/collector")) calls.push(req.method());
    });
    await page.goto("/");
    await page.getByTitle("Open Traceora DevTools").click();
    await page.getByRole("button", { name: "Load users", exact: true }).click();
    await expect(page.locator("output")).toHaveText("HTTP 200");
    await page.reload();
    await expect(page.getByText("Local · Offline")).toBeVisible();
    expect(calls).toEqual([]);
    const ai = page.getByRole("button", { name: "AI connections" });
    await ai.click();
    await expect(page.getByText("Pair this tab first")).toBeVisible();
    const code = collector.issueCode();
    await pair(page, code);
    await expect(page.getByText("Ready for approval")).toBeVisible();
    const reader = collector.issueReader();
    await expect(page.getByText("1 read-only grant")).toBeVisible({
      timeout: 8000,
    });
    await expect(page.locator(".ai-access")).not.toContainText(reader);
    await ai.click();
    const checkout = page.waitForResponse("**/api/checkout");
    await page.getByText("Auto checkout", { exact: true }).click();
    const response = await checkout;
    const requestId = response.request().headers()["x-traceora-requestid"];
    const header = JSON.parse(response.headers()["x-traceora-events"]);
    expect(header).toHaveLength(2);
    const read = async () => (await collector.read()).events!;
    await expect
      .poll(
        async () =>
          (await read()).filter(
            (e) => e.type === "DATABASE_QUERY" && e.parentId === requestId,
          ).length,
      )
      .toBe(1);
    await expect
      .poll(async () => (await collector.insights()).map((f) => f.ruleId))
      .toContain("failed-request");
    const data = await read();
    const failed = (await collector.insights()).find(
      (f) => f.ruleId === "failed-request",
    )!;
    expect(failed.evidenceIds).toEqual([
      data.find(
        (e) => e.type === "NETWORK_RESPONSE" && e.parentId === requestId,
      )!.id,
    ]);
    for (const event of header)
      expect(data.filter((e) => e.id === event.id)).toHaveLength(1);
    expect(
      data.filter((e) => e.type === "NETWORK_REQUEST" && !e.metadata?.server),
    ).toHaveLength(1);
    expect(data.some((e) => e.id === requestId)).toBe(true);
    expect(JSON.stringify(data)).not.toMatch(
      /Insufficient|Stripe|replayConfig|amount|SELECT|traceora\/collector/,
    );
    expect(
      await page.evaluate(() => JSON.stringify(sessionStorage)),
    ).not.toContain(code);
    await page.getByTitle("Clear history").click();
    await expect.poll(async () => (await read()).length).toBe(0);
    expect(await collector.insights()).toEqual([]);
    await expect(
      page.getByText("Local · Connected", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Disconnect", exact: true }).click();
    await page.getByText("Add item", { exact: true }).click();
    await expect(page.getByText(/Local · Disconnected/)).toBeVisible();
    expect(await read()).toEqual([]);
    await pair(page, collector.issueCode());
    await page.getByText("Add item", { exact: true }).click();
    await expect.poll(async () => (await read()).length).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Revoke", exact: true }).click();
    await expect(page.getByText("Local · Offline")).toBeVisible();
    expect(await read()).toEqual([]);
  } finally {
    await collector.close();
  }
});
test("restart mid-request requires fresh pairing and never restores queued data", async ({
  page,
}) => {
  let collector = await startCollector(project);
  try {
    await page.goto("/");
    await page.getByTitle("Open Traceora DevTools").click();
    await pair(page, collector.issueCode());
    const started = page.waitForRequest("**/api/checkout");
    await page.getByText("Auto checkout", { exact: true }).click();
    await started;
    await collector.close();
    collector = await startCollector(project);
    await expect(page.locator("output")).toHaveText("HTTP 400");
    await expect(page.getByText(/Local · Disconnected.*missed/)).toBeVisible();
    await pair(page, collector.issueCode());
    await page.getByRole("button", { name: "Load users", exact: true }).click();
    await expect(page.locator("output")).toHaveText("HTTP 200");
    await expect
      .poll(async () =>
        (await collector.read()).events?.some(
          (e) => e.metadata?.status === 200,
        ),
      )
      .toBe(true);
    expect(
      (await collector.read()).events?.some((e) => e.metadata?.status === 400),
    ).toBe(false);
  } finally {
    await collector.close();
  }
});

test("bridge denies unexpected origins, reader and Node operations and incompatible protocol versions", async ({
  request,
}) => {
  const origin = "http://127.0.0.1:15198";
  for (const [source, op, version] of [
    [origin + ".invalid", "pair", 1],
    [origin, "node", 1],
    [origin, "read", 1],
    [origin, "mcp", 1],
    [origin, "mcp-health", 1],
    [origin, "request-mcp", 1],
    [origin, "pair", 2],
  ] as const) {
    const res = await request.post("/__traceora/collector", {
      headers: { Origin: source },
      data: { op, version },
    });
    expect(res.status()).toBe(403);
  }
});
