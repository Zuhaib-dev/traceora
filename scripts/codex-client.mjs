import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
export async function codexClient(t, cwd, env) {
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
  return { send, threadId: thread.id };
}
