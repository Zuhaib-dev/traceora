import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import ts from "typescript";
import { test, expect } from "@playwright/test";
import { catalog } from "../apps/web/app/docs/catalog";
import {
  releaseVersion,
  archiveVersion,
  site,
  url,
  packages,
} from "../apps/web/app/docs/releases";

test("sitemap lists every public page with unique search and sharing metadata", async ({
  request,
}) => {
  const paths = [
    "/",
    "/features",
    "/blogs",
    ...catalog().map((t) => url(t.slug)),
  ];
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(
    [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort(),
  ).toEqual(paths.map((p) => site + p).sort());
  expect(await (await request.get("/robots.txt")).text()).toContain(
    "Sitemap: " + site + "/sitemap.xml",
  );
  const titles = new Set<string>();
  const pages = new Map<string, string>();
  for (const path of [
    ...paths,
    ...catalog("previous").map((t) => url(t.slug, "previous")),
    ...catalog("archived").map((t) => url(t.slug, "archived")),
  ]) {
    const res = await request.get(path);
    expect(res.status(), path).toBe(200);
    const html = await res.text();
    pages.set(path, html);
    expect(html).toContain('property="og:image" content="' + site + '/og.png"');
    const canonical = html.match(/rel="canonical" href="([^"]+)"/)?.[1];
    const shared = html.match(/property="og:url" content="([^"]+)"/)?.[1];
    expect(new URL(canonical!).href).toBe(site + path);
    expect(new URL(shared!).href).toBe(site + path);
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toMatch(/name="description" content="[^"]+"/);
    expect(html.match(/<h1[ >]/g)?.length).toBe(1);
    expect(html.includes('name="robots" content="noindex')).toBe(
      path.startsWith("/docs/0.5.0") || path.startsWith("/docs/0.5.2"),
    );
    const title = html.match(/<title>([^<]+)<\/title>/)?.[1];
    expect(title).toContain("Traceora");
    titles.add(title!);
    if (path.startsWith("/docs")) {
      expect(html).toContain('"@type":"TechArticle"');
      for (const anchor of html.matchAll(/href="#([^"]+)"/g))
        expect(html, path).toContain('id="' + anchor[1] + '"');
    }
  }
  for (const [path, html] of pages) {
    for (const [, href] of html.matchAll(/<a [^>]*?href="([^"]*)"/g)) {
      const link = new URL(href, site + path);
      if (link.origin !== site) continue;
      expect(pages.has(link.pathname), path + " links to " + href).toBeTruthy();
      if (link.hash)
        expect(
          pages.get(link.pathname)?.includes('id="' + link.hash.slice(1) + '"'),
          path + " links to " + href,
        ).toBeTruthy();
    }
  }
  for (const image of ["/og.png", "/og.jpg", "/opengraph-image.jpg"]) {
    const res = await request.get(image);
    expect(res.ok()).toBeTruthy();
    expect(res.headers()["content-type"]).toContain("image/png");
  }
  expect(titles.size).toBe(
    paths.length + catalog("archived").length + catalog("previous").length,
  );
  expect((await request.get("/docs/missing")).status()).toBe(404);
});

test("all packages have versioned, searchable instructions for both releases", async ({
  request,
}) => {
  for (const archived of [false, true]) {
    const index = await (
      await request.get("/search/" + (archived ? "archived" : "stable"))
    ).json();
    for (const pkg of packages) {
      if (archived && ["cli", "mcp"].includes(pkg.slug)) continue;
      const topic = catalog(archived ? "archived" : "stable").find(
        (t) => t.slug === pkg.slug,
      )!;
      expect(index).toContainEqual(
        expect.objectContaining({
          href: url(pkg.slug, archived ? "archived" : "stable"),
        }),
      );
      expect(topic.sections[0].install).toContain(
        pkg.name + "@" + (archived ? archiveVersion : releaseVersion),
      );
    }
  }
});

test("quickstart copies the selected command and switches versions in place", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-write", "clipboard-read"]);
  await page.goto("/docs");
  await page.getByRole("button", { name: "pnpm", exact: true }).click();
  await page
    .locator(".install")
    .getByRole("button", { name: "Copy code" })
    .click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "pnpm add @traceora/core@" +
      releaseVersion +
      " @traceora/react@" +
      releaseVersion,
  );
  await page
    .locator(".docs-sidebar")
    .getByRole("link", { name: "React", exact: true })
    .click();
  await expect(page.locator(".install code")).toHaveText(/pnpm add/);
  await expect(page.locator("#provider code")).toContainText("devtools: true");
  await page.locator("#provider h2 a").click();
  await page.locator(".doc-versions summary").click();
  await page
    .locator(".doc-versions")
    .getByText(/archived/)
    .click();
  await expect(page).toHaveURL(/docs\/0\.5\.0\/react#provider$/);
  await expect(page.locator("#trace code")).toContainText("console.table");
  await page.getByRole("button", { name: "Use light theme" }).click();
  await page.reload();
  await expect(page.locator(".docs")).toHaveClass(/docs-light/);
});

test("search is deferred and keyboard navigation opens the right section", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto("/docs");
  await expect(page.locator("h1")).toHaveText("Quickstart");
  expect(requests.some((r) => r.includes("/search/"))).toBeFalsy();
  await page.keyboard.press("Control+k");
  const input = page.getByRole("combobox");
  await input.fill("open in editor");
  await expect(page.getByRole("option").first()).toContainText(
    "Open in editor",
  );
  await input.press("ArrowDown");
  await expect(input).toHaveAttribute("aria-activedescendant", "result-1");
  await input.press("ArrowUp");
  await input.press("Enter");
  await expect(page).toHaveURL(/docs\/vite-plugin#editor$/);
  await expect(page.locator("#editor h2")).toBeInViewport();
  await page.getByRole("button", { name: "Search documentation" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("desktop and phone layouts fit, with working navigation and deferred video", async ({
  page,
}, info) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const width of [1360, 768, 375, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [
      "/",
      "/features",
      "/blogs",
      "/docs",
      "/docs/0.5.0/express",
      "/docs/mcp",
      "/docs/react",
    ]) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        path + " at " + width,
      ).toBeLessThanOrEqual(width);
      if (["/", "/docs", "/docs/mcp"].includes(path))
        await page.screenshot({
          path: info.outputPath(
            (path === "/" ? "home" : path === "/docs" ? "docs" : "mcp") +
              "-" +
              width +
              ".png",
          ),
        });
    }
  }
  await page.locator(".docs-jump summary").click();
  await page
    .getByRole("navigation", { name: "Page sections" })
    .getByRole("link", { name: "Provider configuration" })
    .click();
  await expect(page.locator("#config h2")).toBeInViewport();
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("dialog").getByText("Next.js", { exact: true }).click();
  await expect(page).toHaveURL(/docs\/next$/);
  await page.goto("/");
  expect(requests.some((r) => r.includes(".mp4"))).toBeFalsy();
  await expect
    .poll(() =>
      page
        .locator("figure img")
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await page.getByRole("link", { name: /DevTools v/ }).click();
  await expect(page).toHaveURL(/docs\/devtools$/);
  await page.goto("/");
  await page.getByRole("button", { name: "See how it works" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("link", { name: "Start tracing" }).click();
  await expect(page).toHaveURL(/\/docs$/);
  expect(errors).toEqual([]);
});

test("READMEs and package homepages point to real guides with matching versions", () => {
  const paths = new Set(
    [false, true].flatMap((archived) =>
      catalog(archived ? "archived" : "stable").flatMap((topic) => {
        const href = url(topic.slug, archived ? "archived" : "stable");
        return [href, ...topic.sections.map((s) => href + "#" + s.id)];
      }),
    ),
  );
  const files = [
    "README.md",
    "examples/express-server/README.md",
    "tools/mcp/README.md",
    "tools/cli/README.md",
    "docs/migration.md",
    "CONTRIBUTING.md",
    "examples/react-vite/README.md",
    "docs/README.md",
  ];
  expect(releaseVersion).toMatch(/^1\.\d+\.\d+$/);
  expect(packages).toHaveLength(9);
  for (const { name, slug, version } of packages) {
    expect(version).toBe(releaseVersion);
    const folder =
      (["cli", "mcp"].includes(slug) ? "tools/" : "packages/") + slug;
    const manifest = JSON.parse(readFileSync(folder + "/package.json", "utf8"));
    expect(manifest.homepage).toBe(site + url(slug));
    const file = folder + "/README.md";
    const markdown = readFileSync(file, "utf8");
    expect(
      markdown
        .split("\n")
        .some(
          (line) =>
            line.startsWith("npm install ") && line.split(" ").includes(name),
        ),
    ).toBe(true);
    for (const badge of ["v", "dm", "l"])
      expect(markdown).toContain(
        "https://img.shields.io/npm/" + badge + "/" + name + "?",
      );
    expect(markdown).toContain("v" + version);
    expect(markdown).toContain(site + url(slug));
    files.push(file);
  }
  for (const file of files) {
    const markdown = readFileSync(file, "utf8");
    const headings = Array.from(markdown.matchAll(/^#{1,6} (.+)$/gm), (m) =>
      m[1]
        .toLowerCase()
        .replace(/[^a-z0-9 -]/g, "")
        .trim()
        .replace(/ /g, "-"),
    );
    for (const [, id] of markdown.matchAll(/\]\(#([a-z0-9-]+)\)/g))
      expect(headings, file + " missing " + id).toContain(id);
    expect(markdown).not.toMatch(
      /\/docs\/preview(?:[/?#)"\s]|$)|unpublished|v1(?:\.0\.0)? (?:development )?preview|1\.0\.0-dev|@0\.5\.0/,
    );
    for (const [, href] of markdown.matchAll(
      /(?:\]\(|href="|src=")([^"\s)]+)/g,
    )) {
      if (href.startsWith(site + "/docs"))
        expect(
          paths.has(href.slice(site.length)),
          file + " links to " + href,
        ).toBe(true);
      if (href.startsWith("."))
        expect(
          existsSync(resolve(dirname(file), href.split("#")[0])),
          file + " links to " + href,
        ).toBe(true);
    }
  }
});
test("TypeScript and JSX examples parse and show the correct React setup", () => {
  for (const archived of [false, true]) {
    const topics = catalog(archived ? "archived" : "stable");

    for (const topic of topics)
      for (const section of topic.sections) {
        if (!section.code || section.file?.startsWith("Terminal")) continue;
        const output = ts.transpileModule(section.code, {
          fileName: section.file?.endsWith(".ts")
            ? "example.ts"
            : "example.tsx",
          reportDiagnostics: true,
          compilerOptions: {
            target: ts.ScriptTarget.ES2022,
            module: ts.ModuleKind.ESNext,
            jsx: ts.JsxEmit.ReactJSX,
          },
        });
        expect(
          output.diagnostics?.map((d) => d.messageText),
          topic.slug + "#" + section.id,
        ).toEqual([]);
      }
    const quickstart = topics[0].sections.map((s) => s.code).join("\n");
    expect(quickstart.includes("devtools: true")).toBe(!archived);
    expect(quickstart.includes("console.table")).toBe(archived);
    expect(quickstart).not.toContain("<TraceoraDevtools");
  }
});
test("guide cards and feature links open the selected topic", async ({
  page,
}) => {
  await page.goto("/blogs");
  await page.getByRole("textbox", { name: "Search guides" }).fill("Playwright");
  await page.getByRole("link", { name: "Playwright", exact: true }).click();
  await expect(page).toHaveURL(/docs\/playwright$/);
  await page.goto("/features");
  await page.getByRole("button", { name: "State changes" }).click();
  await page.getByRole("link", { name: "See it in the docs" }).click();
  await expect(page).toHaveURL(/docs\/state$/);
});

test("old preview links open the current guide", async ({ page }) => {
  await page.goto("/docs/preview/react#provider");
  await expect(page).toHaveURL(/docs\/react#provider$/);
  await expect(page.locator("#provider code")).toContainText("devtools: true");
});

test("v1 packages, demo, live MCP and earlier versions are separate", async ({
  page,
  request,
  context,
}) => {
  await context.grantPermissions(["clipboard-write", "clipboard-read"]);
  expect(packages).toHaveLength(9);
  const index = await (await request.get("/search/stable")).json();
  for (const t of catalog()) {
    const href = url(t.slug);
    expect(new Set(t.sections.map((s) => s.id)).size, t.slug).toBe(
      t.sections.length,
    );
    for (const path of [href, ...t.sections.map((s) => href + "#" + s.id)])
      expect(index).toContainEqual(expect.objectContaining({ href: path }));
  }
  await page.goto("/docs/checkout");
  await page.locator("#demo button").click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "npx traceora mcp setup",
  );
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("approve a reader");
  await page.getByRole("option").first().click();
  await expect(page).toHaveURL(/docs\/mcp#approval$/);
  await page.locator(".doc-versions summary").click();
  await page.locator(".doc-versions a").filter({ hasText: "previous" }).click();
  await expect(page).toHaveURL(/docs\/0\.5\.2$/);
  await expect(page.locator(".install code")).toContainText(
    "@traceora/react@0.5.2",
  );
  await expect(page.locator(".docs-sidebar")).not.toContainText("Live MCP");
  await page.goto("/docs/v1/mcp");
  await expect(page).toHaveURL(/docs\/mcp$/);
});
test("the interactive checkout matches the bundled MCP fixture", async ({
  page,
}) => {
  const events = JSON.parse(readFileSync("tools/mcp/demo.json", "utf8")).events;
  await page.goto("/");
  const buttons = page
    .getByRole("group", { name: "Checkout events" })
    .getByRole("button");
  await expect(buttons).toHaveCount(events.length);
  for (const [i, event] of events.entries()) {
    const button = buttons.nth(i);
    await expect(button).toContainText(event.id);
    await expect(button).toContainText(
      event.timestamp - events[0].timestamp + " ms",
    );
    await button.press("Enter");
    await expect(button).toHaveAttribute("aria-pressed", "true");
  }
  await expect(page.locator(".trace-sample p")).toContainText(
    "one millisecond",
  );
  await page.getByRole("link", { name: /Try this report/ }).click();
  await expect(page.locator("h1")).toHaveText("Debug a checkout");
});

test("archive search and clipboard stay on the archived release", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(url("", "archived"));
  await page.locator(".install button[aria-label='Copy code']").click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(
    "@traceora/react@" + archiveVersion,
  );
  await page.getByRole("button", { name: "Search documentation" }).click();
  await page.getByRole("combobox").fill("playwright");
  await page.getByRole("option").first().click();
  await expect(page).toHaveURL(/docs\/0\.5\.0\/playwright/);
});
