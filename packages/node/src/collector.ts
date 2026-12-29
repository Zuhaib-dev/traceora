import {
  isTraceEvent,
  analyzeInsights,
  type InsightOptions,
  projectTraceEvent,
  type TraceEvent,
  type CollectorReply,
} from "@traceora/core";
import { randomBytes, createHash } from "node:crypto";
import {
  realpathSync,
  mkdirSync,
  lstatSync,
  chmodSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import { createServer, request, type IncomingMessage } from "node:http";
import { tmpdir } from "node:os";

const secret = () => randomBytes(24).toString("hex");
const maxBody = 128 * 1024;
export const denied: CollectorReply = { version: 1, status: "denied" };
export const retry: CollectorReply = { version: 1, status: "retry" };
export interface LocalMessage {
  version: 1;
  op:
    | "pair"
    | "node"
    | "batch"
    | "clear"
    | "revoke"
    | "status"
    | "read"
    | "mcp"
    | "request-mcp"
    | "mcp-health";
  token?: string;
  session?: string;
  generation?: number;
  sequence?: number;
  events?: TraceEvent[];
}
type Result = CollectorReply & { events?: TraceEvent[] };
export async function readMessage(req: IncomingMessage): Promise<LocalMessage> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > maxBody) throw Error("Batch limit");
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}

function endpoint(project: string) {
  if (typeof process.getuid !== "function")
    throw Error("Connected mode requires Unix user permissions");
  const uid = process.getuid();
  const key = createHash("sha256")
    .update(realpathSync(project))
    .digest("hex")
    .slice(0, 20);
  const dir = join(realpathSync(tmpdir()), "tr-" + uid + "-" + key);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stat = lstatSync(dir);
  if (!stat.isDirectory() || stat.uid !== uid || stat.mode & 0o077)
    throw Error("Unsafe collector directory");
  const socket = join(dir, "s");
  if (Buffer.byteLength(socket) > 102)
    throw Error("Temporary directory path too long");
  return socket;
}

export async function localCall(
  project: string,
  message: LocalMessage,
): Promise<Result> {
  const socketPath = endpoint(project);
  return new Promise((resolve, reject) => {
    const req = request({ socketPath, method: "POST", agent: false }, (res) => {
      const chunks: Buffer[] = [];
      let bytes = 0;
      res.on("data", (chunk) => {
        bytes += chunk.length;
        if (bytes > 17 * 1024 * 1024) res.destroy(Error("Response limit"));
        else chunks.push(chunk);
      });
      res.on("error", reject);
      res.on("end", () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString()));
        } catch {
          reject(Error("Invalid collector response"));
        }
      });
    });
    req.setTimeout(1500, () => req.destroy(Error("Collector timeout")));
    req.on("error", reject);
    req.end(JSON.stringify(message));
  });
}

export async function startCollector(
  project: string,
  limits: { maxEvents?: number; maxBytes?: number; ttlMs?: number } = {},
) {
  const path = endpoint(project);
  const maxEvents = limits.maxEvents ?? 10000,
    maxBytes = limits.maxBytes ?? 16 * 1024 * 1024,
    ttl = limits.ttlMs ?? 1800000;
  if (
    ![maxEvents, maxBytes, ttl].every((n) => Number.isSafeInteger(n) && n > 0)
  )
    throw Error("Invalid collector capacity");
  const projectId = secret();
  let reader = secret();
  const grants = new Map<string, number>();
  // A pending code proves which local stdio process the owner is approving.
  const pending = new Map<string, { token: string; expires: number }>();
  function expireReaders() {
    for (const [code, request] of pending)
      if (request.expires <= Date.now()) pending.delete(code);
    for (const [token, deadline] of grants)
      if (deadline <= Date.now()) grants.delete(token);
  }
  let code = "",
    deadline = 0,
    session = "",
    generation = 0,
    dropped = 0,
    bytes = 0;
  const writers = new Map<string, { kind: "browser" | "node"; ack: number }>();
  const rows = new Map<
    string,
    { event: TraceEvent; time: number; size: number }
  >();
  function purge() {
    for (const [id, row] of rows) {
      if (
        rows.size <= maxEvents &&
        bytes <= maxBytes &&
        row.time > Date.now() - ttl
      )
        break;
      rows.delete(id);
      bytes -= row.size;
      dropped++;
    }
  }
  function clear() {
    code = "";
    grants.clear();
    pending.clear();
    rows.clear();
    writers.clear();
    generation++;
    bytes = 0;
    dropped = 0;
  }
  function revoke() {
    clear();
    session = "";
    reader = secret();
    code = "";
  }
  function issueCode() {
    code = randomBytes(12).toString("hex");
    deadline = Date.now() + 120000;
    return code;
  }
  function handle(m: LocalMessage): Result {
    if (!m || m.version !== 1) return denied;
    purge();
    expireReaders();
    const ok = (): Result => ({
      version: 1,
      status: "ok",
      session,
      generation,
      dropped,
      ...(grants.size ? { readers: grants.size } : {}),
    });
    if (
      (m.op === "read" && m.token === reader) ||
      (m.op === "mcp" && grants.has(m.token ?? ""))
    )
      return { ...ok(), events: Array.from(rows.values(), (row) => row.event) };
    if (m.op === "mcp-health")
      return { version: 1, status: session ? "ok" : "stale" };
    if (
      m.op === "request-mcp" &&
      session &&
      typeof m.token === "string" &&
      /^[a-f0-9]{48}$/.test(m.token)
    ) {
      for (const [id, request] of pending)
        if (request.token === m.token)
          return { version: 1, status: "ok", token: id };
      if (pending.size >= 8 || grants.has(m.token)) return denied;
      const id = randomBytes(6).toString("hex");
      pending.set(id, { token: m.token, expires: Date.now() + 120000 });
      return { version: 1, status: "ok", token: id };
    }
    if (m.op === "pair") {
      if (!code || m.token !== code || Date.now() >= deadline) return denied;
      revoke();
      session = secret();
      const token = secret();
      writers.set(token, { kind: "browser", ack: 0 });
      return { ...ok(), token, capabilities: ["batch", "clear", "revoke"] };
    }
    // Only local, same-user IPC clients may register as Node producers.
    if (m.op === "node") {
      if (!session || writers.size >= 64) return denied;
      const token = secret();
      writers.set(token, { kind: "node", ack: 0 });
      return { ...ok(), token, capabilities: ["batch"] };
    }
    if (!session || m.session !== session || m.generation !== generation)
      return { version: 1, status: "stale" };
    const writer = writers.get(m.token ?? "");
    if (!writer) return denied;
    if (writer.kind === "browser") {
      if (m.op === "revoke") {
        revoke();
        return ok();
      }
      if (m.op === "clear") {
        clear();
        writer.ack = 0;
        writers.set(m.token!, writer);
        return ok();
      }
    }
    if (m.op === "status") return ok();
    const { events, sequence } = m;
    if (
      m.op !== "batch" ||
      !sequence ||
      !Number.isSafeInteger(sequence) ||
      sequence < 1 ||
      !Array.isArray(events) ||
      !events.length ||
      events.length > 32 ||
      !events.every(isTraceEvent) ||
      !Number.isSafeInteger(sequence + events.length)
    )
      return denied;
    const last = sequence + events.length - 1;
    if (last <= writer.ack) return { ...ok(), ack: last };
    // A server cannot inject unrelated requests into the paired tab. Only
    // accept direct or nested descendants of a retained browser request.
    if (writer.kind === "node") {
      const parents = new Map<string, TraceEvent>();
      for (const event of events) {
        const parent =
          event.parentId &&
          (parents.get(event.parentId) ?? rows.get(event.parentId)?.event);
        if (
          !parent ||
          !event.traceId ||
          event.traceId !== parent.traceId ||
          !(parent.type === "NETWORK_REQUEST" || parent.metadata?.server)
        )
          return retry;
        parents.set(event.id, event);
      }
    }
    dropped += Math.max(0, sequence - writer.ack - 1);
    for (const [index, event] of events.entries()) {
      if (sequence + index <= writer.ack || rows.has(event.id)) continue;
      const safe = projectTraceEvent(event, "collector");
      if (writer.kind === "node")
        safe.metadata = { ...safe.metadata, server: true };
      const size = Buffer.byteLength(JSON.stringify(safe)) + 1;
      rows.set(safe.id, { event: safe, time: Date.now(), size });
      bytes += size;
    }
    writer.ack = last;
    purge();
    return { ...ok(), ack: last };
  }
  const server = createServer(async (req, res) => {
    let result: Result = denied;
    try {
      if (req.method === "POST") result = handle(await readMessage(req));
    } catch {
      /* malformed batch */
    }
    res.end(JSON.stringify(result));
  });
  server.maxConnections = 64;
  server.requestTimeout = 3000;
  server.setTimeout(3000, (socket) => socket.destroy());
  async function listen() {
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(path, () => {
        server.off("error", reject);
        resolve();
      });
    });
  }
  try {
    await listen();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE") throw error;
    try {
      await localCall(project, { version: 1, op: "status" });
    } catch (cause) {
      if (
        (cause as NodeJS.ErrnoException).code === "ECONNREFUSED" &&
        lstatSync(path).isSocket()
      ) {
        unlinkSync(path);
        await listen();
      } else throw error;
    }
    if (!server.listening) throw error;
  }
  chmodSync(path, 0o600);
  const expiry = setInterval(purge, Math.min(ttl, 30000));
  expiry.unref();
  return {
    issueCode,
    approveReader(code: string) {
      expireReaders();
      const request = pending.get(code);
      if (!session || !request || grants.size >= 8)
        throw Error(
          "Unknown or expired code, or grant limit reached. Ask for traceora_status again or revoke-mcp.",
        );
      pending.delete(code);
      grants.set(request.token, Date.now() + 30 * 60_000);
    },
    issueReader() {
      expireReaders();
      if (!session || grants.size >= 8)
        throw Error("Pair a browser first or revoke existing readers");
      const token = secret();
      grants.set(token, Date.now() + 30 * 60_000);
      return token;
    },
    revokeReaders() {
      grants.clear();
      pending.clear();
    },
    get reader() {
      return reader;
    },
    revoke,
    read: () => localCall(project, { version: 1, op: "read", token: reader }),
    async insights(options?: InsightOptions) {
      const result = await localCall(project, {
        version: 1,
        op: "read",
        token: reader,
      });
      if (!result.session || result.generation === undefined || !result.events)
        return [];
      return analyzeInsights(result.events, options, {
        projectId,
        sessionId: result.session,
        generation: result.generation,
      });
    },
    async close() {
      clearInterval(expiry);
      revoke();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    },
  };
}
