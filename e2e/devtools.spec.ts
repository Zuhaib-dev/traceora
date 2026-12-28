import { test, expect, type Page } from "@playwright/test";
import type { EventEmitter } from "../packages/core/src";
import { attachTraceoraReport } from "../packages/playwright/src";

declare global {
  interface Window {
    __traceora_emitter?: EventEmitter;
  }
}
const events = (page: Page) =>
  page.evaluate(() => window.__traceora_emitter!.getAll());
const panel = (page: Page) => page.locator(".panel");
async function open(page: Page) {
  await page.goto("/");
  await page.getByTitle("Open Traceora DevTools").click();
  await expect(panel(page)).toBeVisible();
}
test("panel activity does not profile itself or generate false warnings", async ({
  page,
}) => {
  await open(page);
  const renders = async () =>
    (await events(page)).filter((e) => e.type === "COMPONENT_RENDER").length;
  const before = await renders();
  for (const name of ["Errors", "React", "Network", "State", "Perf", "All"])
    await page.getByRole("button", { name, exact: true }).click();
  expect(await renders()).toBe(before);
  expect(
    (await events(page)).filter((e) => e.type === "PERFORMANCE_WARNING"),
  ).toHaveLength(0);
});
test("navigation and reload preserve position, filters and bounded summaries, clear forgets them", async ({
  page,
}) => {
  await open(page);
  const grip = page.locator(".brand");
  const rect = (await grip.boundingBox())!;
  await page.mouse.move(rect.x + 10, rect.y + 10);
  await page.mouse.down();
  await page.mouse.move(rect.x - 80, rect.y - 80);
  await page.mouse.up();
  const pos = await panel(page).boundingBox();
  await page.getByText("Load users", { exact: true }).first().click();
  await expect(page.locator("output")).toHaveText("HTTP 200");
  await page.getByRole("button", { name: "Network", exact: true }).click();
  await page.evaluate(() =>
    history.pushState({}, "", "/account?code=do-not-store"),
  );
  await expect(panel(page)).toBeVisible();
  await page.goto("/orders");
  await expect(
    page.getByRole("button", { name: "Network", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.locator(".row").filter({ hasText: "Load users" }),
  ).toBeVisible();
  expect(await panel(page).boundingBox()).toEqual(pos);
  expect(JSON.stringify(await events(page))).not.toMatch(
    /do-not-store|replayConfig|SELECT \*/,
  );
  await page.getByTitle("Clear history").click();
  await page.reload();
  await expect(panel(page)).toBeVisible();
  await expect(page.locator(".row")).toHaveCount(0);
  await page.getByLabel("Preserve log").uncheck();
  await page.getByRole("button", { name: "Load users", exact: true }).click();
  await expect(page.locator("output")).toHaveText("HTTP 200");
  await page.reload();
  await expect(page.getByLabel("Preserve log")).not.toBeChecked();
  await expect(page.locator(".row")).toHaveCount(0);
  await page.getByTitle("Close Traceora").click();
  await page.reload();
  await expect(page.getByTitle("Open Traceora DevTools")).toBeVisible();
});
test("failure crosses the Express boundary and can be searched, exported and reopened", async ({
  page,
}, testInfo) => {
  await open(page);
  const checkout = page.waitForResponse("**/api/checkout");
  await page.getByRole("button", { name: "Checkout", exact: true }).click();
  await expect(page.locator("output")).toHaveText("HTTP 400");
  await page.getByLabel("Search events").fill("Payment Processor");
  await expect(page.locator(".row")).toHaveCount(1);
  await expect(page.locator(".inspector")).toContainText("Insufficient funds");
  const trace = (await events(page)).filter((e) => e.traceId);
  const request = trace.find(
    (e) => e.source === "window.fetch" && e.type === "NETWORK_REQUEST",
  )!;
  const response = await checkout;
  expect(response.request().headers()["x-traceora-requestid"]).toBe(request.id);
  expect(response.headers()["x-traceora-requestid"]).toBe(request.id);
  const server = trace.find((e) => e.source === "Payment Processor")!;
  expect(server).toMatchObject({
    parentId: request.id,
    traceId: request.traceId,
    type: "ERROR",
  });
  expect(request.parentId).toBe(trace[0].id);
  await expect(page.locator(".waterfall button")).toHaveCount(trace.length);
  await page.getByTitle("Review and export").click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download JSON" }).click();
  const file = await (await download).path();
  await page.locator("input[type=file]").setInputFiles(file);
  await expect(page.getByText("Report", { exact: true })).toBeVisible();
  await expect(
    page.locator(".row").filter({ hasText: "HTTP 400" }),
  ).toBeVisible();
  await expect(page.getByText("Mock", { exact: true })).toHaveCount(0);
  await page.getByText("Go live").click();
  expect(
    await attachTraceoraReport(page, testInfo, { onlyOnFailure: false }),
  ).toBe(true);
});
test("crash leaves the inspector and editor bridge available", async ({
  page,
}) => {
  await open(page);
  await page.getByText("Crash React").click();
  await expect(page.getByText("Component crashed")).toBeVisible();
  await page.getByRole("button", { name: "Errors", exact: true }).click();
  await page
    .locator(".row")
    .filter({ hasText: "Checkout summary" })
    .first()
    .click();
  const editor = page.getByRole("button", { name: "Open in editor" });
  await expect(editor).toBeVisible();
  await page.route("**/__open-in-editor?*", (r) =>
    r.fulfill({ json: { opened: true } }),
  );
  const req = page.waitForRequest("**/__open-in-editor?*");
  await page.getByLabel("Preferred editor").selectOption("cursor");
  await editor.click();
  expect(new URL((await req).url()).searchParams.get("editor")).toBe("cursor");
  expect(new URL((await req).url()).searchParams.get("file")).toMatch(
    /src\/App.tsx:\d+:\d+$/,
  );
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Order summary")).toBeVisible();
});
test("mock, remove, replay with confirmation and pause", async ({ page }) => {
  await open(page);
  const load = page.getByRole("button", { name: "Load users", exact: true });
  await load.click();
  await expect(page.locator("output")).toHaveText("HTTP 200");
  await page.locator(".row").filter({ hasText: "HTTP 200" }).first().click();
  await page.getByText("Mock", { exact: true }).click();
  await page.getByLabel("HTTP status").fill("503");
  await page.getByText("Apply mock").click();
  await load.click();
  await expect(page.locator("output")).toHaveText("HTTP 503");
  await page.getByText("Remove mock").click();
  page.once("dialog", (d) => d.accept());
  await page.getByText("Replay", { exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Replay returned HTTP 200" }),
  ).toBeVisible();
  await page.getByTitle("Pause timeline").click();
  await page.getByText("Console warn", { exact: true }).click();
  await expect(
    page.locator(".row").filter({ hasText: "Cart inventory" }),
  ).toHaveCount(0);
  await page.getByTitle("Resume timeline").click();
  await expect(
    page.locator(".row").filter({ hasText: "Cart inventory" }),
  ).toHaveCount(1);
});
test("production bundle mounts with one React and no diagnostics", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:14198/");
  await page.getByText("Add item").click();
  await expect(page.getByText(/Quantity.*2/)).toBeVisible();
  await expect(page.locator("[data-traceora]")).toHaveCount(0);
  expect(await page.evaluate(() => !!window.__traceora_emitter)).toBe(false);
  expect(errors).toEqual([]);
});
test("v0.5.2 checkout reports open offline without live actions", async ({
  page,
}) => {
  await open(page);
  await page
    .locator("input[type=file]")
    .setInputFiles("compatibility/0.5.2/checkout.json");
  await expect(page.getByText("Report", { exact: true })).toBeVisible();
  await expect(page.locator(".row")).toHaveCount(1);
  await expect(page.locator(".row")).toContainText("HTTP 400");
  await expect(page.locator(".waterfall button")).toHaveCount(5);
  await page.locator(".waterfall button").filter({ hasText: "POST" }).click();
  await expect(page.locator(".inspector pre")).toContainText(
    "src/Checkout.tsx",
  );
  for (const name of ["Mock", "Replay", "Open in editor"])
    await expect(page.getByRole("button", { name, exact: true })).toHaveCount(
      0,
    );
  await page.getByText("Go live").click();
  await expect(page.getByText("Live", { exact: true })).toBeVisible();
});
test("panel fits mobile and desktop", async ({ page }, testInfo) => {
  await open(page);
  await page.getByText("Load users", { exact: true }).first().click();
  await expect(page.locator("output")).toHaveText("HTTP 200");
  await page.locator(".row").filter({ hasText: "HTTP 200" }).first().click();
  for (const width of [1360, 768, 414, 375, 320]) {
    await page.setViewportSize({ width, height: 740 });
    await expect
      .poll(async () => (await panel(page).boundingBox())!.width)
      .toBeLessThanOrEqual(width - 16);
    await expect(page.locator(".inspector")).toBeVisible();
    expect(
      await panel(page).evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("panel-" + width + ".png"),
    });
  }
  await page.getByTitle("Back to events").click();
  await expect(page.locator(".list")).toBeVisible();
});

test("XHR reuse removes finished listeners and omits query parameters", async ({
  page,
}) => {
  await open(page);
  const ids: string[] = [];
  page.on("request", (req) => {
    if (req.resourceType() === "xhr")
      ids.push(req.headers()["x-traceora-requestid"]);
  });
  await page.evaluate(async () => {
    const xhr = new XMLHttpRequest();
    for (const url of [
      "/api/users?code=hidden",
      "/api/users?code=hidden-again",
    ]) {
      await new Promise<void>((resolve, reject) => {
        xhr.open("GET", url);
        xhr.onload = () => resolve();
        xhr.onerror = reject;
        xhr.send();
      });
    }
  });
  const data = await events(page);
  expect(data.filter((e) => e.type === "NETWORK_RESPONSE")).toHaveLength(2);
  expect(data.filter((e) => e.type === "DATABASE_QUERY")).toHaveLength(2);
  const requests = data.filter((e) => e.type === "NETWORK_REQUEST");
  expect(requests).toHaveLength(2);
  expect(ids).toEqual(requests.map((r) => r.id));
  for (const request of requests) {
    const children = data.filter((e) => e.parentId === request.id);
    expect(children.map((e) => e.type)).toEqual([
      "DATABASE_QUERY",
      "NETWORK_RESPONSE",
    ]);
    expect(children[1].metadata?.status).toBe(200);
  }
  expect(JSON.stringify(data)).not.toContain("hidden");
});
test("unavailable session storage leaves the live panel functional", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "sessionStorage", {
      get() {
        throw Error("Storage unavailable");
      },
    }),
  );
  await open(page);
  await page.getByText("Add item").click();
  await page.getByRole("button", { name: "State", exact: true }).click();
  await expect(page.locator(".row").filter({ hasText: "Cart" })).toHaveCount(1);
});
test("production does not load the panel or propagate a trace ID", async ({
  page,
}) => {
  const scripts: Promise<string>[] = [];
  page.on("response", (response) => {
    if (response.request().resourceType() === "script")
      scripts.push(response.text());
  });
  await page.goto("http://127.0.0.1:14198/");
  const request = page.waitForRequest("**/api/users");
  await page.getByText("Load users").click();
  expect((await request).headers()["x-traceora-traceid"]).toBeUndefined();
  await expect(page.getByTitle("Open Traceora DevTools")).toHaveCount(0);
  // Detect even an inlined panel, independent of the bundler's chunk filenames.
  const loaded = await Promise.all(scripts);
  expect(loaded.length).toBeGreaterThan(0);
  expect(loaded.join("")).not.toContain("Open Traceora DevTools");
});
test("legacy panel registration survives route unmounts and renders only once", async ({
  page,
}) => {
  await page.goto("/legacy");
  await page.getByTitle("Open Traceora DevTools").click();
  await page.getByText("Crash React").click();
  await expect(page.getByText("Component crashed")).toBeVisible();
  await expect(panel(page)).toHaveCount(1);
  await expect(panel(page)).toBeVisible();
  await page.getByText("Try again").click();
  await expect(panel(page)).toHaveCount(1);
});

test("overlapping checkouts and an unrelated poll keep independent requests", async ({
  page,
}) => {
  await open(page);
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    "**/api/checkout",
    async (route) => {
      await wait;
      await route.continue();
    },
    { times: 1 },
  );
  const started = page.waitForRequest("**/api/checkout");
  await page.getByRole("button", { name: "Checkout", exact: true }).click();
  await started;
  try {
    await page.getByText("Auto checkout", { exact: true }).click();
    await page.evaluate(async () => {
      await fetch("/api/users");
    });
    await expect(page.locator("output")).toHaveText("HTTP 400");
  } finally {
    release();
  }
  await expect
    .poll(
      async () =>
        (await events(page)).filter((e) => e.type === "NETWORK_RESPONSE")
          .length,
    )
    .toBe(3);
  const data = await events(page);
  const requests = data.filter(
    (e) => e.type === "NETWORK_REQUEST" && e.source === "window.fetch",
  );
  expect(requests).toHaveLength(3);
  const roots = data.filter((e) => e.type === "USER_INTERACTION");
  expect(roots.map((e) => e.source)).toEqual(["Checkout", "Click button"]);
  for (const [i, root] of roots.entries())
    expect(requests[i]).toMatchObject({
      traceId: root.traceId,
      parentId: root.id,
    });
  expect(requests[2].parentId).toBeUndefined();
  expect(requests[2].metadata?.background).toBe(true);
  expect(new Set(requests.map((e) => e.traceId)).size).toBe(3);
  const responses = data.filter((e) => e.type === "NETWORK_RESPONSE");
  expect(responses).toHaveLength(3);
  expect(responses.at(-1)?.parentId).toBe(requests[0].id);
  for (const req of requests) {
    const children = data.filter((e) => e.parentId === req.id);
    const poll = String(req.metadata?.url).endsWith("/users");
    expect(
      children.find((e) => e.type === "NETWORK_RESPONSE")?.metadata?.status,
    ).toBe(poll ? 200 : 400);
    expect(
      children.find((e) => e.source === (poll ? "MySQL" : "Payment Processor"))
        ?.traceId,
    ).toBe(req.traceId);
  }
});

test("XHR cancellation and clear discard late responses", async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", "/api/users");
    xhr.send();
    xhr.abort();
  });
  const error = (await events(page)).find((e) => e.type === "NETWORK_ERROR");
  expect(error?.metadata?.aborted).toBe(true);
  await page.evaluate(async () => {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", "/api/users");
    await new Promise<void>((resolve, reject) => {
      xhr.onload = () => resolve();
      xhr.onerror = reject;
      xhr.send();
      window.__traceora_emitter!.clear();
    });
  });
  expect((await events(page)).filter((e) => e.traceId)).toEqual([]);
});

test("keyboard submit and nested submit clicks produce one private root each", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTitle("Open Traceora DevTools")).toBeVisible();
  await page.evaluate(() => {
    const form = document.createElement("form");
    form.innerHTML =
      '<input value="customer-private"><button type="submit" id="customer-private"><span>Pay customer-private</span></button>';
    form.onsubmit = (e) => {
      e.preventDefault();
      void fetch("/api/users");
    };
    document.body.prepend(form);
  });
  for (const keyboard of [true, false]) {
    const response = page.waitForResponse("**/api/users");
    if (keyboard) await page.locator("form input").press("Enter");
    else await page.locator("form span").click();
    await response;
  }
  const data = await events(page);
  const roots = data.filter((e) => e.type === "USER_INTERACTION");
  expect(roots.map((e) => e.source)).toEqual(["Submit form", "Submit form"]);
  expect(
    data.filter((e) => e.type === "NETWORK_REQUEST").map((e) => e.parentId),
  ).toEqual(roots.map((e) => e.id));
  expect(JSON.stringify(data)).not.toContain("customer-private");
});

test("only synchronous fetch, XHR and history share a stopped click", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByTitle("Open Traceora DevTools")).toBeVisible();
  await page.evaluate(() => {
    const button = document.createElement("button");
    button.textContent = "Scope";
    button.onclick = async (e) => {
      e.stopPropagation();
      history.pushState(
        { private: "hidden-user" },
        "",
        "/account/hidden-user?token=hidden-user",
      );
      const xhr = new XMLHttpRequest();
      xhr.open("GET", "/api/users");
      xhr.send();
      void fetch("/api/users");
      await Promise.resolve();
      void fetch("/api/users");
      setTimeout(() => void fetch("/api/users"), 0);
    };
    document.body.prepend(button);
  });
  await page.getByRole("button", { name: "Scope" }).press("Space");
  await expect
    .poll(
      async () =>
        (await events(page)).filter((e) => e.type === "NETWORK_RESPONSE")
          .length,
    )
    .toBe(4);
  const data = await events(page);
  const roots = data.filter((e) => e.type === "USER_INTERACTION");
  expect(roots).toHaveLength(1);
  const req = data.filter((e) => e.type === "NETWORK_REQUEST");
  expect(req.map((e) => e.parentId)).toEqual([
    roots[0].id,
    roots[0].id,
    undefined,
    undefined,
  ]);
  expect(new Set(req.map((e) => e.traceId)).size).toBe(3);
  expect(data.find((e) => e.type === "ROUTE_CHANGE")?.parentId).toBe(
    roots[0].id,
  );
  expect(JSON.stringify(data)).not.toContain("hidden-user");
});

test("panel, ignored subtrees, editable content and synthetic clicks stay out of automatic actions", async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => {
    const box = document.createElement("div");
    box.innerHTML =
      "<button data-traceora-ignore>Ignore</button><div contenteditable><button>Editable</button></div><button>Synthetic</button>";
    document.body.prepend(box);
    box.querySelectorAll("button")[2].click();
  });
  await page.getByText("Ignore", { exact: true }).click();
  await page.getByText("Editable", { exact: true }).click();
  await page.getByRole("button", { name: "Network", exact: true }).click();
  expect(
    (await events(page)).filter((e) => e.type === "USER_INTERACTION"),
  ).toEqual([]);
});

test("Perf links failed checkout evidence, supports rule suppression and reanalyzes offline reports", async ({
  page,
}) => {
  await open(page);
  await page.getByText("Auto checkout", { exact: true }).click();
  await expect(page.locator("output")).toHaveText("HTTP 400");
  const perf = page.getByRole("button", { name: "Perf", exact: true });
  await perf.click();
  const search = page.getByLabel("Search events");
  await search.fill("failed-request");
  const finding = page.locator(".finding");
  await expect(finding).toHaveCount(1);
  await expect(finding).toContainText("confirmed");
  await expect(finding).toContainText("HTTP 400");
  await finding.click();
  await expect(page.locator(".inspector pre")).toContainText('"status": 400');
  await page.getByTitle("Mute Failed request until reload").click();
  await expect(finding).toHaveCount(0);
  await page.getByRole("button", { name: "Restore 1 muted" }).click();
  await expect(finding).toHaveCount(1);
  await page
    .locator("input[type=file]")
    .setInputFiles("compatibility/0.5.2/checkout.json");
  await expect(page.getByText("Report", { exact: true })).toBeVisible();
  await perf.click();
  await search.fill("failed-request");
  await expect(finding).toContainText("HTTP 400");
  await finding.click();
  await expect(page.locator(".inspector pre")).toContainText('"status": 400');
  await expect(page.getByText("Replay", { exact: true })).toHaveCount(0);
});
test("Perf shows a render burst with inspectable evidence without adding recursive warnings", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("button", { name: "Perf", exact: true }).click();
  await page.getByLabel("Search events").fill("frequent-render");
  await expect(page.locator(".finding")).toHaveCount(0);
  await page.getByRole("button", { name: /Render burst/ }).click();
  await expect(page.locator(".finding").first()).toContainText(
    "commits within one second",
  );
  const select = page
    .getByLabel("Evidence for Frequent component renders")
    .first();
  await select.selectOption({ index: 2 });
  await expect(page.locator(".inspector")).toContainText("COMPONENT RENDER");
  expect(
    (await events(page)).some((e) => e.type === "PERFORMANCE_WARNING"),
  ).toBe(false);
});
