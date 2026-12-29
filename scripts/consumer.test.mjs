import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdirSync,
  readFileSync,
  mkdtempSync,
  realpathSync,
  writeFileSync,
  rmSync,
  readdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { chromium } from "@playwright/test";
import { codexClient } from "./codex-client.mjs";
test(
  "isolated app sends a failed checkout to Codex and stops tracing in production",
  { timeout: 220000 },
  async (t) => {
    const cwd = realpathSync(mkdtempSync(join(tmpdir(), "shop-")));
    const teardown = [];
    t.after(async () => {
      try {
        for (const close of teardown.reverse()) await close();
      } finally {
        rmSync(cwd, { recursive: true, force: true });
      }
    });
    execFileSync("pnpm", [
      "--filter",
      "@traceora/*",
      "--filter",
      "!@traceora/web",
      "pack",
      "--pack-destination",
      cwd,
    ]);
    const deps = {
      react: "19.3.0",
      "react-dom": "19.3.0",
      vite: "8.3.1",
      express: "5",
      next: "16.3.3",
    };

    for (const name of readdirSync(cwd).filter((n) => n.endsWith(".tgz"))) {
      const pkg = JSON.parse(
        execFileSync("tar", ["-xOf", name, "package/package.json"], { cwd }),
      );
      assert.equal(pkg.version, "1.0.0");
      deps[pkg.name] = "file:./" + name;
    }
    assert.equal(
      Object.keys(deps).filter((n) => n.startsWith("@traceora/")).length,
      9,
    );
    const write = (name, text) => writeFileSync(join(cwd, name), text);
    write(
      "package.json",
      JSON.stringify({
        name: "order-desk",
        private: true,
        type: "module",
        dependencies: deps,
      }),
    );
    execFileSync(
      "npm",
      [
        "install",
        "--ignore-scripts",
        "--no-audit",
        "--no-fund",
        "--prefer-offline",
      ],
      { cwd, stdio: "inherit" },
    );
    execFileSync("npm", ["ls", "@traceora/core", "@traceora/react"], {
      cwd,
      stdio: "inherit",
    });
    const env = {
      HOME: cwd,
      CODEX_HOME: cwd,
      PATH: process.env.PATH,
      TMPDIR: tmpdir(),
    };
    const cli = join(cwd, "node_modules/.bin/traceora");
    const run = (...args) =>
      execFileSync(cli, args, { cwd, env, encoding: "utf8", stdio: "pipe" });
    write(
      "index.html",
      '<div id="root"></div><script type="module" src="/main.jsx"></script>',
    );
    write(
      "main.jsx",
      `import React from "react";
 import {createRoot} from "react-dom/client";
 function Shop(){
 const [result,show]=React.useState("Ready");
 return <main><button onClick={()=>fetch("/order",{method:"POST"}).then(r=>show(String(r.status)))}>Place order</button><output>{result}</output></main>
 }
 createRoot(document.getElementById("root")).render(<Shop/>);`,
    );
    assert.throws(() => run("init", "--apply"), /--framework/);
    run("init", "--framework", "react", "--apply");
    run("rollback", "--framework", "react", "--apply");
    write(
      "main.jsx",
      `import {TraceoraProvider} from "@traceora/react";\n` +
        readFileSync(join(cwd, "main.jsx"), "utf8").replace(
          "<Shop/>",
          "<TraceoraProvider config={{devtools:true,autoTrace:true,connectedMode:true,propagateRequestId:true}}><Shop/></TraceoraProvider>",
        ),
    );
    write(
      "server.mjs",
      `import express from "express";
 import {createServer,preview} from "vite";
 import {traceora,emitTraceEvent} from "@traceora/express";
 import {collectorBridge,startCollector} from "@traceora/node";
 import {traceoraPlugin} from "@traceora/vite-plugin";
 export async function shop(root){
 const collector=await startCollector(root);
 const app=express();
 app.use(traceora({enabled:true}));
 app.post("/order",(req,res)=>{emitTraceEvent({type:"STATE_CHANGE",source:"private@example.org"});res.status(422).json({message:"Missing postal code"})});
 const bridge={name:"shop",configureServer(server){server.middlewares.use((req,res,next)=>req.url==="/order"?app(req,res,next):next())}};
 const config={root,configFile:false,logLevel:"error"};
 const dev=await createServer({...config,plugins:[traceoraPlugin({collector:collectorBridge(root,"http://127.0.0.1:19452")}),bridge],server:{host:"127.0.0.1",port:19452,strictPort:true}});
 await dev.listen();
 return {collector,dev,async prod(){return preview({...config,preview:{host:"127.0.0.1",port:19453,strictPort:true}})}};
 }`,
    );
    const { shop } = await import(join(cwd, "server.mjs"));
    const { collector, dev, prod } = await shop(cwd);
    teardown.push(async () => {
      await dev.close();
      await collector.close();
    });
    const browser = await chromium.launch();
    teardown.push(() => browser.close());
    const page = await browser.newPage();
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => console.error(e.message));
    await page.goto("http://127.0.0.1:19452/");
    await page.getByTitle("Open Traceora DevTools").click();
    await page.getByText("Connect collector", { exact: true }).click();
    await page.getByLabel("Collector code").fill(collector.issueCode());
    await page.getByRole("button", { name: "Pair", exact: true }).click();
    await page.getByText("Local · Connected").waitFor();
    await page.getByText("Place order").click();
    await page.locator("output").getByText("422").waitFor();
    run("mcp", "setup", "--client", "codex", "--apply");
    const { send, threadId } = await codexClient(t, cwd, env);
    const call = async (tool) =>
      JSON.stringify(
        await send("mcpServer/tool/call", {
          threadId,
          server: "traceora",
          tool: "traceora_" + tool,
          arguments: {},
        }),
      );
    collector.approveReader(
      (await call("status")).match(/approve ([a-f0-9]{12})/)[1],
    );
    const issues = await call("issues");
    assert.match(issues, /failed-request/);
    const activity = await call("activity");
    assert.match(activity, /422/);
    assert.doesNotMatch(activity, /private@example|Missing postal/);
    assert.ok((await collector.read()).events.some((e) => e.metadata?.server));
    collector.revokeReaders();
    assert.doesNotMatch(await call("issues"), /failed-request/);
    // A running Vite dev server sets NODE_ENV in its process. Run a real production build in a fresh process.
    write(
      "vite.config.mjs",
      'import {traceoraPlugin} from "@traceora/vite-plugin"; export default {plugins:[traceoraPlugin()]};',
    );
    execFileSync(join(cwd, "node_modules/.bin/vite"), ["build"], { cwd, env });
    const server = await prod();
    teardown.push(() => server.close());
    await page.route("**/order", (r) => r.fulfill({ status: 200, body: "ok" }));
    await page.goto("http://127.0.0.1:19453/");
    const request = page.waitForRequest("**/order");
    await page.getByText("Place order").click();
    assert.ok(
      !Object.keys((await request).headers()).some((h) =>
        h.startsWith("x-traceora"),
      ),
    );
    await page.locator("output").getByText("200").waitFor();
    assert.equal(await page.locator("[data-traceora]").count(), 0);
    // Exercise the documented App Router boundary with the installed tarballs.
    mkdirSync(join(cwd, "app/api/users"), { recursive: true });
    write(
      "app/layout.jsx",
      `import {TraceoraNextProvider} from "@traceora/next/client";
      export default function Layout({children}) {
        return <html lang="en"><body><TraceoraNextProvider>{children}</TraceoraNextProvider></body></html>
      }`,
    );
    write(
      "app/page.jsx",
      `"use client";
      import {useState} from "react";
      export default function Users(){
        const [count,setCount]=useState(null);
        return <button onClick={async()=>setCount((await (await fetch("/api/users")).json()).length)}>Users {count}</button>
      }`,
    );
    write(
      "app/api/users/route.js",
      `import {withTraceora,emitTraceEvent} from "@traceora/next";
      export const dynamic="force-dynamic";
      export const GET=withTraceora(async function users(){
        emitTraceEvent({type:"STATE_CHANGE",source:"Users API"});
        return Response.json([{id:1}]);
      });`,
    );
    const next = join(cwd, "node_modules/.bin/next");
    const options = {
      cwd,
      env: { ...env, NEXT_TELEMETRY_DISABLED: "1" },
      stdio: "inherit",
    };
    execFileSync(next, ["build", "--webpack"], { ...options, timeout: 90000 });
    const app = spawn(
      next,
      ["start", "--hostname", "127.0.0.1", "--port", "19454"],
      options,
    );
    teardown.push(() => app.kill());
    const origin = "http://127.0.0.1:19454";
    for (let i = 0; i < 80; i++) {
      assert.equal(app.exitCode, null);
      if (
        await fetch(origin).then(
          (r) => r.ok,
          () => false,
        )
      )
        break;
      await new Promise((resolve) => setTimeout(resolve, 125));
    }
    await page.goto(origin);
    const response = page.waitForResponse("**/api/users");
    await page.getByRole("button", { name: "Users" }).click();
    const users = await response;
    assert.equal(users.status(), 200);
    for (const headers of [users.headers(), users.request().headers()]) {
      assert.ok(!Object.keys(headers).some((h) => h.startsWith("x-traceora")));
    }
    await page.getByText("Users 1").waitFor();
    assert.equal(await page.getByTitle("Open Traceora DevTools").count(), 0);
  },
);
