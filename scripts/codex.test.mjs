import { startCollector, localCall } from "../packages/node/dist/index.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawn, execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
test(
  "Codex app server discovers Traceora and calls a tool without a model turn",
  { timeout: 35000 },
  async (t) => {
    const cwd = realpathSync(mkdtempSync(join(tmpdir(), "codex-fixture-")));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    const env = {
      HOME: cwd,
      CODEX_HOME: cwd,
      PATH: process.env.PATH,
      TMPDIR: tmpdir(),
    };
    execFileSync(
      process.execPath,
      [
        resolve("scripts/traceora.mjs"),
        "mcp",
        "setup",
        "--client",
        "codex",
        "--demo",
        "--apply",
      ],
      { cwd, env },
    );
    const collector = await startCollector(cwd);
    t.after(() => collector.close());
    const { token, session, generation } = await localCall(cwd, {
      version: 1,
      op: "pair",
      token: collector.issueCode(),
    });
    execFileSync(
      process.execPath,
      [
        resolve("scripts/traceora.mjs"),
        "mcp",
        "setup",
        "--client",
        "codex",
        "--apply",
      ],
      { cwd, env },
    );
    const batch = await localCall(cwd, {
      version: 1,
      op: "batch",
      session,
      generation,
      token,
      sequence: 1,
      events: [
        {
          type: "NETWORK_RESPONSE",
          id: "codex_event",
          traceId: "codex_live",
          timestamp: Date.now(),
          source: "hidden@example.com",
          metadata: { status: 400 },
        },
      ],
    });
    assert.equal(batch.ack, 1);
    const { promisify } = await import("node:util");
    const { execFile } = await import("node:child_process");
    const doctor = await promisify(execFile)(
      process.execPath,
      [resolve("scripts/traceora.mjs"), "mcp", "doctor", "--client", "codex"],
      { cwd, env },
    );
    assert.match(doctor.stdout, /Collector paired/);
    const child = spawn("codex", ["app-server"], {
      cwd,
      env,
      stdio: ["pipe", "pipe", "ignore"],
    });
    t.after(() => {
      child.stdin.end();
      child.kill();
    });
    let id = 0;
    const pending = new Map();
    createInterface({ input: child.stdout }).on("line", (line) => {
      const reply = JSON.parse(line);
      pending.get(reply.id)?.(reply);
      pending.delete(reply.id);
    });
    const send = async (method, params) => {
      const reply = await new Promise((resolve) => {
        pending.set(++id, resolve);
        child.stdin.write(JSON.stringify({ id, method, params }) + "\n");
      });
      if (reply.error) throw Error(reply.error.message);
      return reply.result;
    };
    await send("initialize", {
      clientInfo: { name: "traceora-test", version: "1" },
      capabilities: { experimentalApi: true },
    });
    child.stdin.write('{"method":"initialized"}\n');
    const { thread } = await send("thread/start", { cwd, ephemeral: true });
    const server = "traceora-demo",
      threadId = thread.id;
    const { data } = await send("mcpServerStatus/list", {
      threadId,
      serverName: server,
    });
    assert.equal(
      Object.keys(data.find((d) => d.name === server).tools).length,
      8,
    );
    const result = await send("mcpServer/tool/call", {
      threadId,
      server,
      tool: "traceora_issues",
      arguments: {},
    });
    assert.match(JSON.stringify(result), /failed-request/);
    const live = async () =>
      JSON.stringify(
        await send("mcpServer/tool/call", {
          threadId,
          server: "traceora",
          tool: "traceora_status",
          arguments: {},
        }),
      );
    const code = (await live()).match(/approve ([0-9a-f]{12})/);
    assert.ok(code);
    collector.approveReader(code[1]);
    assert.match(await live(), /available.{1,5}true/);
    const traces = async () =>
      JSON.stringify(
        await send("mcpServer/tool/call", {
          threadId,
          server: "traceora",
          tool: "traceora_traces",
          arguments: {},
        }),
      );
    const evidence = await traces();
    assert.match(evidence, /codex_live/);
    assert.doesNotMatch(evidence, /hidden@example/);
    collector.revokeReaders();
    assert.doesNotMatch(await traces(), /codex_live/);
    assert.match(await live(), /available.{1,5}false/);
  },
);
